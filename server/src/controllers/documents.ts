import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/documents.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const DOCUMENT_TYPES = [
  "pan_card","aadhaar","passport","driving_licence","voter_id","birth_certificate",
  "property_sale_deed","property_tax_receipt","vehicle_rc","vehicle_insurance",
  "puc_certificate","bank_passbook","fd_certificate","insurance_policy",
  "investment_statement","education_certificate","other",
] as const;

const createSchema = z.object({
  familyMemberId: z.string().optional(),
  documentType: z.enum(DOCUMENT_TYPES),
  name: z.string().min(1).max(200),
  referenceNumber: z.string().max(100).optional(),
  issueDate: z.string().datetime().optional(),
  expiryDate: z.string().datetime().optional(),
  physicalLocation: z.string().max(300).optional(),
  digitalHint: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  referenceNumber: z.string().max(100).optional(),
  issueDate: z.string().datetime().nullable().optional(),
  expiryDate: z.string().datetime().nullable().optional(),
  physicalLocation: z.string().max(300).optional(),
  digitalHint: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const type = req.query.type ? z.enum(DOCUMENT_TYPES).parse(req.query.type) : undefined;
  res.json({ success: true, data: await svc.listDocuments((req as AuthenticatedRequest).userId, type) });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createSchema.parse(req.body);
  res.status(201).json({ success: true, data: await svc.createDocument((req as AuthenticatedRequest).userId, parsed) });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateSchema.parse(req.body);
  res.json({ success: true, data: await svc.updateDocument(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed) });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteDocument(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true });
});
