import httpStatus from 'http-status';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { getPublicApiOrigin } from '../../app/utils/imageStorage';
import { ImageUploadService } from './imageUpload.service';

const uploadImage = catchAsync(async (req, res) => {
  const publicApiOrigin = getPublicApiOrigin(req);
  const result = req.file
    ? await ImageUploadService.uploadImageBuffer(
        req.file.buffer,
        req.file.mimetype,
        publicApiOrigin,
      )
    : await ImageUploadService.uploadImage(
        req.body.image,
        req.body.mimeType,
        publicApiOrigin,
      );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Image uploaded successfully.',
    data: result,
  });
});

export const ImageUploadController = { uploadImage };
