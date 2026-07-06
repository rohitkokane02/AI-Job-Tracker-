const prisma = require('../config/db');
const { analysisQueue } = require('../queues/analysisQueue');

/**
 * @desc    Trigger AI resume-job match analysis for a job application
 * @route   POST /api/v1/analysis/match
 * @access  Private
 */
const triggerAnalysis = async (req, res, next) => {
  const { applicationId } = req.body;

  if (!applicationId) {
    return res.status(400).json({
      success: false,
      error: { message: 'Application ID is required to run analysis.' },
    });
  }

  try {
    // 1. Verify application exists and belongs to user
    const application = await prisma.application.findFirst({
      where: { id: applicationId, userId: req.user.id },
      include: { resume: true, job: true },
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        error: { message: 'Job application not found.' },
      });
    }

    if (!application.resumeId) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please attach a resume to this job application before starting analysis.' },
      });
    }

    // 2. Queue the analysis job using BullMQ
    const queueJob = await analysisQueue.add(
      `analyze-${applicationId}`,
      { applicationId },
      {
        jobId: `analysis-job:${applicationId}`, // Deduplicates duplicate analysis requests running in parallel
      }
    );

    res.status(202).json({
      success: true,
      message: 'Analysis queued successfully.',
      data: {
        jobId: queueJob.id,
        status: 'queued',
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Check the status of a queued AI analysis job
 * @route   GET /api/v1/analysis/status/:jobId
 * @access  Private
 */
const getAnalysisStatus = async (req, res, next) => {
  const { jobId } = req.params;

  try {
    const job = await analysisQueue.getJob(jobId);

    if (!job) {
      // If the job is not in the queue, check if the report was already generated and saved in PostgreSQL
      const applicationId = jobId.split(':')[1];
      if (applicationId) {
        const report = await prisma.aiReport.findFirst({
          where: { applicationId },
        });

        if (report) {
          return res.status(200).json({
            success: true,
            data: {
              status: 'completed',
              reportId: report.id,
            },
          });
        }
      }

      return res.status(404).json({
        success: false,
        error: { message: 'Analysis job not found.' },
      });
    }

    const state = await job.getState(); // waiting, active, completed, failed, delayed

    res.status(200).json({
      success: true,
      data: {
        jobId: job.id,
        status: state,
        progress: job.progress,
        failedReason: job.failedReason,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get the completed AI match report for a specific application
 * @route   GET /api/v1/analysis/report/:id
 * @access  Private
 */
const getAnalysisReport = async (req, res, next) => {
  const { id } = req.params; // Report ID or Application ID

  try {
    // Look up by report ID first, then fallback to application ID
    let report = await prisma.aiReport.findFirst({
      where: {
        OR: [
          { id },
          { applicationId: id }
        ],
        application: {
          userId: req.user.id
        }
      },
      include: {
        application: {
          include: {
            job: {
              select: {
                companyName: true,
                jobTitle: true,
              }
            }
          }
        }
      }
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        error: { message: 'AI analysis report not found.' },
      });
    }

    res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  triggerAnalysis,
  getAnalysisStatus,
  getAnalysisReport,
};
