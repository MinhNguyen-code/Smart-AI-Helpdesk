import multer from 'multer';
import config from '../config/index.js';
import { ALLOWED_IMAGE_MIME_TYPES } from '../constants/domainConstants.js';
import { AppError } from '../errors/AppError.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxFileSizeBytes, files: 1 },
  fileFilter(req, file, done) {
    done(null, ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype));
  },
});

export const uploadSingleImage = (req, res, next) =>
  upload.single('file')(req, res, error => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      return next(
        new AppError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'Invalid or oversized image')
      );
    }
    next(error);
  });
