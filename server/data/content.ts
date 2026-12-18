import "server-only";
import { cache } from "react";
import { monthRange } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import { requireAdmin } from "@/server/auth/session";
import * as queries from "@/server/content/queries";
import * as facebook from "@/server/facebook/connection";
import { getPublishing as publishing } from "@/server/facebook/publish";
import * as media from "@/server/media/queries";
import { db } from "./db";

/** The only module pages use to read data. Every function checks the login first. */
async function admin() {
  await requireAdmin();
  return db();
}

/** The zone for every date on screen. Dates are stored in UTC. */
export async function getTimeZone(): Promise<string> {
  await requireAdmin();
  return DEFAULT_TIME_ZONE;
}

export async function getNow(): Promise<Date> {
  await requireAdmin();
  return new Date();
}

export async function listContent(filter: queries.ContentFilter, page: number) {
  return queries.listContent(await admin(), filter, page);
}

/** Cached per request, because a page and its title both need it. */
export const getContent = cache(async (id: string) => queries.getContent(await admin(), id));

export async function getOriginal(id: string) {
  return queries.getOriginal(await admin(), id);
}

export async function listForReview() {
  return queries.listForReview(await admin());
}

export async function countContent() {
  return queries.countContent(await admin());
}

export async function listRecent(take: number) {
  return queries.listRecent(await admin(), take);
}

export async function listActivity(take: number) {
  return queries.listActivity(await admin(), take);
}

export async function listEvents(month: string, timeZone: string) {
  return queries.listEvents(await admin(), monthRange(month, timeZone));
}

export async function listUpcoming(take: number) {
  return queries.listUpcoming(await admin(), take);
}

export async function listPublished() {
  return queries.listPublished(await admin());
}

export async function listImages(page: number) {
  return media.listImages(await admin(), page);
}

export async function listVideos() {
  return media.listVideos(await admin());
}

export async function listImageChoices() {
  return media.listImageChoices(await admin());
}

export async function getImage(id: string) {
  return media.getImage(await admin(), id);
}

export async function listContentActivity(id: string) {
  return queries.listContentActivity(await admin(), id);
}

export async function listActivityPage(page: number) {
  return queries.listActivityPage(await admin(), page);
}

export async function getFacebookStatus() {
  return facebook.getStatus(await admin());
}

/** Null when Facebook can't be reached or the login took too long. */
export async function listFacebookPages() {
  const database = await admin();
  return facebook.listPageChoices(database).catch(() => null);
}

export async function getPublishing(id: string) {
  return publishing(await admin(), id);
}
