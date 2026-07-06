const prisma = require('../config/db');

/**
 * @desc    Create a new job application
 * @route   POST /api/v1/applications
 * @access  Private
 */
const createJobApplication = async (req, res, next) => {
  const {
    companyName,
    jobTitle,
    jobLink,
    location,
    salary,
    notes,
    status,
    dateApplied,
    jobDescription,
    resumeId,
  } = req.body;

  if (!companyName || !jobTitle || !jobDescription) {
    return res.status(400).json({
      success: false,
      error: { message: 'Company name, job title, and job description are required.' },
    });
  }

  try {
    // Check if resume exists and belongs to the user if provided
    if (resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: resumeId, userId: req.user.id },
      });
      if (!resume) {
        return res.status(400).json({
          success: false,
          error: { message: 'The specified resume was not found or does not belong to you.' },
        });
      }
    }

    // Wrap in transaction to create Job first, then Application
    const application = await prisma.$transaction(async (tx) => {
      // 1. Create the Job
      const job = await tx.job.create({
        data: {
          companyName: companyName.trim(),
          jobTitle: jobTitle.trim(),
          jobLink: (jobLink || '').trim(),
          location: (location || 'Remote').trim(),
          salary: salary ? parseFloat(salary) : null,
          jobDescription: jobDescription.trim(),
        },
      });

      // 2. Create the Application
      return await tx.application.create({
        data: {
          userId: req.user.id,
          jobId: job.id,
          resumeId: resumeId || null,
          status: status || 'SAVED',
          dateApplied: dateApplied ? new Date(dateApplied) : new Date(),
          notes: notes ? notes.trim() : null,
        },
        include: {
          job: true,
          resume: {
            select: {
              id: true,
              fileName: true,
              versionLabel: true,
            },
          },
        },
      });
    });

    res.status(201).json({
      success: true,
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all applications for the authenticated user
 * @route   GET /api/v1/applications
 * @access  Private
 */
const listJobApplications = async (req, res, next) => {
  const { status } = req.query;

  try {
    const filters = {
      userId: req.user.id,
    };

    if (status) {
      filters.status = status;
    }

    const applications = await prisma.application.findMany({
      where: filters,
      include: {
        job: true,
        resume: {
          select: {
            id: true,
            fileName: true,
            versionLabel: true,
          },
        },
        aiReports: {
          orderBy: { createdAt: 'desc' },
          take: 1, // Get the latest report
          select: {
            id: true,
            matchScore: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      count: applications.length,
      data: applications,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a single job application
 * @route   GET /api/v1/applications/:id
 * @access  Private
 */
const getJobApplication = async (req, res, next) => {
  const { id } = req.params;

  try {
    const application = await prisma.application.findFirst({
      where: { id, userId: req.user.id },
      include: {
        job: true,
        resume: true,
        aiReports: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        error: { message: 'Job application not found.' },
      });
    }

    res.status(200).json({
      success: true,
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a job application details or status
 * @route   PATCH /api/v1/applications/:id
 * @access  Private
 */
const updateJobApplication = async (req, res, next) => {
  const { id } = req.params;
  const { status, notes, resumeId, salary, location, jobLink } = req.body;

  try {
    // Verify ownership
    const application = await prisma.application.findFirst({
      where: { id, userId: req.user.id },
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        error: { message: 'Job application not found.' },
      });
    }

    // Verify resume ownership if updated
    if (resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: resumeId, userId: req.user.id },
      });
      if (!resume) {
        return res.status(400).json({
          success: false,
          error: { message: 'Specified resume not found.' },
        });
      }
    }

    // Run updates in transaction
    const updatedApplication = await prisma.$transaction(async (tx) => {
      // Update linked Job details if provided
      if (salary !== undefined || location !== undefined || jobLink !== undefined) {
        const jobUpdates = {};
        if (salary !== undefined) jobUpdates.salary = salary ? parseFloat(salary) : null;
        if (location !== undefined) jobUpdates.location = location.trim();
        if (jobLink !== undefined) jobUpdates.jobLink = jobLink.trim();

        await tx.job.update({
          where: { id: application.jobId },
          data: jobUpdates,
        });
      }

      // Update Application details
      return await tx.application.update({
        where: { id },
        data: {
          status: status || undefined,
          notes: notes !== undefined ? notes.trim() : undefined,
          resumeId: resumeId !== undefined ? (resumeId || null) : undefined,
        },
        include: {
          job: true,
          resume: {
            select: {
              id: true,
              fileName: true,
              versionLabel: true,
            },
          },
        },
      });
    });

    res.status(200).json({
      success: true,
      data: updatedApplication,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a job application
 * @route   DELETE /api/v1/applications/:id
 * @access  Private
 */
const deleteJobApplication = async (req, res, next) => {
  const { id } = req.params;

  try {
    const application = await prisma.application.findFirst({
      where: { id, userId: req.user.id },
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        error: { message: 'Job application not found.' },
      });
    }

    // Delete application (Prisma schema cascade deletes job/aiReports linked)
    await prisma.$transaction(async (tx) => {
      await tx.application.delete({
        where: { id },
      });
      // Delete the job itself since it is 1:1 linked
      await tx.job.delete({
        where: { id: application.jobId },
      });
    });

    res.status(200).json({
      success: true,
      message: 'Job application deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createJobApplication,
  listJobApplications,
  getJobApplication,
  updateJobApplication,
  deleteJobApplication,
};
