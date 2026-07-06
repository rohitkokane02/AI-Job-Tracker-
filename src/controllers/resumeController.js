const prisma = require('../config/db');
const { extractTextFromPdf } = require('../services/pdfService');

/**
 * @desc    Upload and parse a new resume
 * @route   POST /api/v1/resumes
 * @access  Private
 */
const uploadResume = async (req, res, next) => {
  const { versionLabel } = req.body;

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: { message: 'Please upload a PDF resume file.' },
    });
  }

  try {
    const label = (versionLabel || 'Resume A').trim();

    // 1. Extract text in-memory using PDF service
    const parsedText = await extractTextFromPdf(req.file.buffer);

    // 2. Mock S3 Key for local storage tracking (avoids requiring AWS credentials for MVP)
    const s3Key = `resumes/${req.user.id}/${Date.now()}-${req.file.originalname}`;

    // 3. Save Resume record to Postgres database
    const resume = await prisma.resume.create({
      data: {
        userId: req.user.id,
        fileName: req.file.originalname,
        s3Key,
        versionLabel: label,
        parsedText,
        isActive: true,
      },
      select: {
        id: true,
        fileName: true,
        versionLabel: true,
        isActive: true,
        createdAt: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Resume uploaded and parsed successfully.',
      data: resume,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all resumes for the authenticated user
 * @route   GET /api/v1/resumes
 * @access  Private
 */
const listResumes = async (req, res, next) => {
  try {
    const resumes = await prisma.resume.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fileName: true,
        versionLabel: true,
        isActive: true,
        createdAt: true,
      },
    });

    res.status(200).json({
      success: true,
      count: resumes.length,
      data: resumes,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a resume
 * @route   DELETE /api/v1/resumes/:id
 * @access  Private
 */
const deleteResume = async (req, res, next) => {
  const { id } = req.params;

  try {
    const resume = await prisma.resume.findFirst({
      where: { id, userId: req.user.id },
    });

    if (!resume) {
      return res.status(404).json({
        success: false,
        error: { message: 'Resume not found.' },
      });
    }

    await prisma.resume.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: 'Resume deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadResume,
  listResumes,
  deleteResume,
};
