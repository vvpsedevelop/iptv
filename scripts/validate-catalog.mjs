import { readFile } from "node:fs/promises";

const raw = await readFile(new URL("../data/channels.json", import.meta.url), "utf8");
const channels = JSON.parse(raw);
if (!Array.isArray(channels)) throw new Error("data/channels.json must contain an array");

const ids = new Set();
const errors = [];
const allowedCountries = new Set(["RU", "AZ"]);
const allowedCategories = new Set(["movies", "series", "music", "news", "sports", "general"]);

for (const [index, channel] of channels.entries()) {
  const prefix = `channels[${index}]`;
  if (!channel.id || typeof channel.id !== "string") errors.push(`${prefix}: missing id`);
  if (!channel.name || typeof channel.name !== "string") errors.push(`${prefix}: missing name`);
  if (!allowedCountries.has(channel.country)) errors.push(`${prefix}: invalid country ${channel.country}`);
  if (!Array.isArray(channel.categories) || !channel.categories.every(c => allowedCategories.has(c))) {
    errors.push(`${prefix}: invalid categories`);
  }
  if (channel.website && !/^https?:\/\//i.test(channel.website)) errors.push(`${prefix}: website must be HTTP(S)`);
  if (ids.has(channel.id)) errors.push(`${prefix}: duplicate id ${channel.id}`);
  ids.add(channel.id);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Catalog OK: ${channels.length} entries, no duplicate IDs.`);
}
