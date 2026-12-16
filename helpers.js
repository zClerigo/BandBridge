import { ObjectId } from 'mongodb';

const usStateCodes = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
);

export function isUsStateCode(value) {
  return usStateCodes.has(value);
}

export function validateString(value, name = 'Value') {
  if (typeof value !== 'string' || value.trim() === '') {
    throw `${name} must be a non-empty string.`;
  }
  return value.trim();
}

export function optionalString(value, name = 'Value', maxLength = 1000) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw `${name} must be a string.`;
  value = value.trim();
  if (value.length > maxLength) throw `${name} must be ${maxLength} characters or fewer.`;
  return value;
}

export function validateObjectId(value, name = 'Id') {
  if (value instanceof ObjectId) return value;
  if (typeof value !== 'string') throw `${name} must be a string.`;
  const id = value.trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) throw `${name} is not a valid id.`;
  return new ObjectId(id);
}

export function optionalUrl(value, name = 'URL') {
  const url = optionalString(value, name, 2000);
  if (url === '') return '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    throw `${name} must start with http:// or https://.`;
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw `${name} must be a valid URL.`;
  }
  if (!parsed.hostname) throw `${name} must be a valid URL.`;
  return url;
}

export function parseList(value, separator = ',', max = 50) {
  if (value === undefined || value === null) return [];
  if (typeof value !== 'string') throw 'List input must be a string.';
  const items = [];
  const parts = value.replace(/\r/g, '').split(separator === '\n' ? '\n' : /[,\n]/);
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item !== '') items.push(item);
  }
  if (items.length > max) throw `Lists can have at most ${max} items.`;
  return items;
}

function validateCoordinate(value, name, limit) {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  if (value < -limit || value > limit) {
    throw new RangeError(`${name} must be between ${-limit} and ${limit}.`);
  }

  return value;
}

export function validateCoordinates(latitude, longitude) {
  return {
    latitude: validateCoordinate(latitude, 'Latitude', 90),
    longitude: validateCoordinate(longitude, 'Longitude', 180)
  };
}

export function validateLocation(location) {
  if (location === null || typeof location !== 'object' || Array.isArray(location)) {
    throw new TypeError('Location must be an object.');
  }

  return {
    city: validateString(location.city, 'City'),
    state: validateString(location.state, 'State'),
    ...validateCoordinates(location.latitude, location.longitude)
  };
}
