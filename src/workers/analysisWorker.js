const { Worker } = require('bullmq');
const crypto = require('crypto');
const prisma = require('../config/db');
const { generateAnalysis } = require('../services/aiService');
const Redis = require('ioredis');
const { redisConfig } = require('../config/redis');

// Helper to compute sha256 hash of resume + job text to prevent redundant LLM billing
const computeCacheHash = (resumeText, jobDescription) => {
  const combined = `${resumeText.trim()}::${jobDescription.trim()}`;
  return crypto.createHash('sha256').update(combined).digest('hex');
};

const workerConnection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', redisConfig);

const analysisWorker = new Worker(
  'analysisQueue',
  async (job) => {
    const { applicationId } = job.data;

    console.log(`[Worker] Starting analysis for Application ID: ${applicationId} (Job ID: ${job.id})`);

    // 1. Fetch application details
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        resume: true,
        job: true,
      },
    });

    if (!application) {
      throw new Error(`Application with ID ${applicationId} not found.`);
    }

    if (!application.resume) {
      throw new Error(`No resume linked to Application ID ${applicationId}.`);
    }

    // 2. Compute text hash
    const cacheHash = computeCacheHash(application.resume.parsedText, application.job.jobDescription);

    // 3. Check for existing analysis with this hash
    const cachedReport = await prisma.aiReport.findFirst({
      where: { cacheHash },
    });

    let matchScore;
    let details;

    if (cachedReport) {
      console.log(`[Worker] Cache hit for hash ${cacheHash}. Reusing analysis.`);
      matchScore = cachedReport.matchScore;
      details = cachedReport.details;
    } else {
      console.log(`[Worker] Cache miss. Invoking AI Engine...`);
      // Call Gemini AI service
      const aiResult = await generateAnalysis(
        application.resume.parsedText,
        application.job.jobDescription
      );
      
      matchScore = aiResult.matchScore;
      details = aiResult;
    }

    // 4. Save report in transaction to ensure notification is also written
    const result = await prisma.$transaction(async (tx) => {
      const report = await tx.aiReport.create({
        data: {
          applicationId,
          resumeId: application.resume.id,
          matchScore,
          details,
          cacheHash,
        },
      });

      await tx.notification.create({
        data: {
          userId: application.userId,
          type: 'SUCCESS',
          title: 'Analysis Complete',
          message: `AI resume analysis for ${application.job.companyName} (${application.job.jobTitle}) is ready. Match Score: ${matchScore}%`,
        },
      });

      return report;
    });

    console.log(`[Worker] Completed analysis successfully for Application ID: ${applicationId}`);
    return result;
  },
  {
    connection: workerConnection,
    concurrency: 2, // Limit concurrent AI calls per worker node to protect rate limits
  }
);

// Event listener for failed jobs
analysisWorker.on('failed', async (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed: ${err.message}`);
  
  if (job && job.attemptsMade >= job.opts.attempts) {
    try {
      const { applicationId } = job.data;
      const application = await prisma.application.findUnique({
        where: { id: applicationId },
      });

      if (application) {
        await prisma.notification.create({
          data: {
            userId: application.userId,
            type: 'ERROR',
            title: 'Analysis Failed',
            message: `Could not complete AI analysis for your application. Error: ${err.message}`,
          },
        });
      }
    } catch (notifyError) {
      console.error('[Worker] Failed to write failure notification:', notifyError.message);
    }
  }
});

module.exports = {
  analysisWorker,
};
