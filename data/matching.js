import { validateCoordinates } from '../helpers.js';
import { DAYS } from './profiles.js';

export function normalizeMatchValue(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function normalizeMatchValues(values) {
  return new Set(Array.isArray(values) ? values.map(normalizeMatchValue).filter(Boolean) : []);
}

const radiansPerDegree = Math.PI / 180;
const earthRadiusMiles = 3958.7613;
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const weekdays = normalizeMatchValues(DAYS);

function locationCoordinates(location) {
  try {
    return validateCoordinates(location?.latitude, location?.longitude);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return null;
    throw error;
  }
}

export function proximityPoints(currentLocation, candidateLocation) {
  const start = locationCoordinates(currentLocation);
  const end = locationCoordinates(candidateLocation);
  if (!start || !end) return 0;

  const latitudeDelta = (end.latitude - start.latitude) * radiansPerDegree;
  const longitudeDelta = (end.longitude - start.longitude) * radiansPerDegree;
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(start.latitude * radiansPerDegree) * Math.cos(end.latitude * radiansPerDegree) *
    Math.sin(longitudeDelta / 2) ** 2;
  const miles = 2 * earthRadiusMiles * Math.asin(Math.min(1, Math.sqrt(haversine)));
  const tolerance = 1e-9; // Keep mathematically exact tier boundaries inclusive after rounding.
  if (miles <= 10 + tolerance) return 5;
  if (miles <= 25 + tolerance) return 3;
  if (miles <= 50 + tolerance) return 1;
  return 0;
}

function minutes(time) {
  if (typeof time !== 'string' || !clockTime.test(time)) return NaN;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function availabilityByDay(slots) {
  const days = new Map();
  if (!Array.isArray(slots)) return days;
  for (const slot of slots) {
    const day = normalizeMatchValue(slot?.day);
    if (!weekdays.has(day)) continue;
    const start = minutes(slot.startTime);
    const end = minutes(slot.endTime);
    if (!(end > start)) continue;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({ start, end });
  }

  for (const [day, ranges] of days) {
    const merged = [];
    ranges.sort((left, right) => left.start - right.start);
    for (const range of ranges) {
      const last = merged.at(-1);
      if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
      else merged.push(range);
    }
    days.set(day, merged);
  }
  return days;
}

export function availabilityTimePoints(currentDays, candidateSlots) {
  let points = 0;
  for (const [day, candidateRanges] of availabilityByDay(candidateSlots)) {
    let overlap = 0;
    for (const current of currentDays.get(day) ?? []) {
      for (const candidate of candidateRanges) {
        overlap += Math.max(0, Math.min(current.end, candidate.end) - Math.max(current.start, candidate.start));
      }
    }
    if (overlap >= 30) points += 2;
  }
  return points;
}

export function groupRequiredRoles(roles) {
  const requirements = new Map();
  for (const role of roles) {
    const instrument = normalizeMatchValue(role?.instrument);
    const skillLevel = normalizeMatchValue(role?.skillLevel);
    if (!instrument || !skillLevel) continue;
    if (!requirements.has(instrument)) requirements.set(instrument, new Set());
    requirements.get(instrument).add(skillLevel);
  }
  return requirements;
}

export function bandAndProjectPoints(requirements, profile) {
  const skillLevel = normalizeMatchValue(profile.skillLevel);
  let points = 0;
  for (const instrument of normalizeMatchValues(profile.instruments)) {
    const skillLevels = requirements.get(instrument);
    if (skillLevels) points += skillLevels.has(skillLevel) ? 5 : 3;
  }
  return points;
}
