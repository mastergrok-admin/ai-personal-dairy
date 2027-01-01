import { z } from "zod";
import { env } from "../config/env.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { emailConfigured, sendHouseholdInviteEmail } from "../services/email.js";
import * as svc from "../services/household.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getParam } from "../utils/params.js";

const role = z.enum(["editor", "viewer"]);
const actor = (req: unknown) => (req as AuthenticatedRequest).userId;

export const get = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.getHousehold(actor(req)) });
});

export const invite = asyncHandler(async (req, res) => {
  const body = z.object({ email: z.string().email(), role }).parse(req.body);
  const { token, email, ownerName } = await svc.invite(actor(req), body.email, body.role);
  const link = `${env.CLIENT_URL}/join?token=${token}`;
  if (emailConfigured) void sendHouseholdInviteEmail(ownerName, email, link, body.role);
  // The link is also returned so it can be shared by hand. It only works for that email address.
  res.status(201).json({ success: true, data: { link, emailed: emailConfigured } });
});

export const cancelInvite = asyncHandler(async (req, res) => {
  await svc.cancelInvite(actor(req), getParam(req.params.id));
  res.json({ success: true });
});

const tokenSchema = z.object({ token: z.string().min(1) });

export const preview = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.previewInvite(tokenSchema.parse(req.query).token) });
});

export const accept = asyncHandler(async (req, res) => {
  await svc.acceptInvite(actor(req), tokenSchema.parse(req.body).token);
  res.json({ success: true });
});

export const changeRole = asyncHandler(async (req, res) => {
  const body = z.object({ role }).parse(req.body);
  await svc.changeRole(actor(req), getParam(req.params.userId), body.role);
  res.json({ success: true });
});

export const removeMember = asyncHandler(async (req, res) => {
  await svc.removeMember(actor(req), getParam(req.params.userId));
  res.json({ success: true });
});
