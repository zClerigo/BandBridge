export function validateString(value, name = 'Value') {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${name} must be a non-empty string.`);
  }

  return value.trim();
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
