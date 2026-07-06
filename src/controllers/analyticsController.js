const prisma = require('../config/db');

/**
 * @desc    Get dashboard metrics and resume A/B conversion rates
 * @route   GET /api/v1/analytics/dashboard
 * @access  Private
 */
const getDashboardAnalytics = async (req, res, next) => {
  const userId = req.user.id;

  try {
    // 1. Fetch user applications with linked resumes and latest AI analysis details
    const applications = await prisma.application.findMany({
      where: { userId },
      include: {
        resume: {
          select: {
            id: true,
            versionLabel: true,
          },
        },
        aiReports: {
          orderBy: { createdAt: 'desc' },
          take: 1, // Only consider the latest evaluation
          select: {
            matchScore: true,
            details: true,
          },
        },
      },
    });

    const totalApplications = applications.length;

    // Return empty dashboard state if no records exist yet
    if (totalApplications === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalApplications: 0,
          totalInterviews: 0,
          totalOffers: 0,
          rejectionRate: 0,
          interviewConversionRate: 0,
          averageMatchScore: 0,
          topPerformingResume: 'N/A',
          stageBreakdown: {
            SAVED: 0,
            APPLIED: 0,
            OA: 0,
            TECHNICAL_INTERVIEW: 0,
            HR_INTERVIEW: 0,
            OFFER: 0,
            REJECTED: 0,
          },
          mostRequestedSkills: [],
          resumePerformance: [],
        },
      });
    }

    // 2. Compute application stages and progression tallies
    let interviewsCount = 0;
    let offersCount = 0;
    let rejectionsCount = 0;

    const stageBreakdown = {
      SAVED: 0,
      APPLIED: 0,
      OA: 0,
      TECHNICAL_INTERVIEW: 0,
      HR_INTERVIEW: 0,
      OFFER: 0,
      REJECTED: 0,
    };

    applications.forEach((app) => {
      const status = app.status;
      if (stageBreakdown[status] !== undefined) {
        stageBreakdown[status]++;
      }

      if (['OA', 'TECHNICAL_INTERVIEW', 'HR_INTERVIEW'].includes(status)) {
        interviewsCount++;
      } else if (status === 'OFFER') {
        offersCount++;
      } else if (status === 'REJECTED') {
        rejectionsCount++;
      }
    });

    // Rejection Rate: percentage of all tracked roles that are in REJECTED state
    const rejectionRate = Math.round((rejectionsCount / totalApplications) * 100);

    // Interview Conversion Rate: active applications (excluding SAVED) that progressed to OA, Interview, or Offer stages
    const activeApplications = applications.filter((a) => a.status !== 'SAVED');
    const advancedApplications = activeApplications.filter((a) =>
      ['OA', 'TECHNICAL_INTERVIEW', 'HR_INTERVIEW', 'OFFER', 'REJECTED'].includes(a.status)
    );

    const interviewConversionRate = activeApplications.length > 0
      ? Math.round((advancedApplications.length / activeApplications.length) * 100)
      : 0;

    // 3. Aggregate AI Match Scores and parse missing skill counts
    let totalScoreSum = 0;
    let reportsCount = 0;
    const skillTally = {};

    applications.forEach((app) => {
      if (app.aiReports && app.aiReports.length > 0) {
        const latestReport = app.aiReports[0];
        totalScoreSum += latestReport.matchScore;
        reportsCount++;

        // Extract skills listed as missing in LLM details
        const detailsObj = latestReport.details;
        if (detailsObj && Array.isArray(detailsObj.missingSkills)) {
          detailsObj.missingSkills.forEach((skill) => {
            const cleanSkill = skill.trim();
            if (cleanSkill) {
              skillTally[cleanSkill] = (skillTally[cleanSkill] || 0) + 1;
            }
          });
        }
      }
    });

    const averageMatchScore = reportsCount > 0 ? Math.round(totalScoreSum / reportsCount) : 0;

    // Sort skills by frequency to reveal "Most Requested Skills"
    const mostRequestedSkills = Object.entries(skillTally)
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // 4. A/B Testing: Analyze conversion rates by Resume Version Label
    const resumeStats = {};

    applications.forEach((app) => {
      if (app.resume) {
        const label = app.resume.versionLabel || 'Resume A';
        if (!resumeStats[label]) {
          resumeStats[label] = {
            total: 0,
            advanced: 0,
          };
        }
        resumeStats[label].total++;
        // If it got past the saved/applied stage, it converted
        if (['OA', 'TECHNICAL_INTERVIEW', 'HR_INTERVIEW', 'OFFER'].includes(app.status)) {
          resumeStats[label].advanced++;
        }
      }
    });

    const resumePerformance = Object.entries(resumeStats).map(([versionLabel, stats]) => {
      const rate = stats.total > 0 ? Math.round((stats.advanced / stats.total) * 100) : 0;
      return {
        versionLabel,
        totalApplications: stats.total,
        conversionRate: rate,
      };
    }).sort((a, b) => b.conversionRate - a.conversionRate || b.totalApplications - a.totalApplications);

    const topPerformingResume = resumePerformance.length > 0 ? resumePerformance[0].versionLabel : 'N/A';

    res.status(200).json({
      success: true,
      data: {
        totalApplications,
        totalInterviews: interviewsCount,
        totalOffers: offersCount,
        rejectionRate,
        interviewConversionRate,
        averageMatchScore,
        topPerformingResume,
        stageBreakdown,
        mostRequestedSkills,
        resumePerformance,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardAnalytics,
};
