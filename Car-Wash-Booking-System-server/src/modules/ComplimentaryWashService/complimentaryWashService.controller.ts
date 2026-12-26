import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import { ComplimentaryWashServiceService } from "./complimentaryWashService.service";

const create = catchAsync(async (req: Request, res: Response) => {
  const result =
    await ComplimentaryWashServiceService.createComplimentaryWashService(
      req.body,
    );
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Free wash service created successfully.",
    data: result,
  });
});

const list = catchAsync(async (req: Request, res: Response) => {
  const result =
    await ComplimentaryWashServiceService.getComplimentaryWashServices({
      searchTerm: String(req.query.searchTerm ?? ""),
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      status: req.query.status ? String(req.query.status) : undefined,
      sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
      sortOrder: req.query.sortOrder === "desc" ? "desc" : "asc",
    });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Free wash services retrieved successfully.",
    data: result.data,
    meta: result.meta,
  });
});

const getOne = catchAsync(async (req: Request, res: Response) => {
  const result =
    await ComplimentaryWashServiceService.getComplimentaryWashServiceById(
      req.params.id,
    );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Free wash service retrieved successfully.",
    data: result,
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  const result =
    await ComplimentaryWashServiceService.updateComplimentaryWashService(
      req.params.id,
      req.body,
    );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Free wash service updated successfully.",
    data: result,
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  const result =
    await ComplimentaryWashServiceService.deleteComplimentaryWashService(
      req.params.id,
    );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Free wash service deleted successfully.",
    data: result,
  });
});

export const ComplimentaryWashServiceController = {
  create,
  list,
  getOne,
  update,
  remove,
};
