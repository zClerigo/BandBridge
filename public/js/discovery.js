(() => {
  const container = document.querySelector('#discovery-map');
  const leaflet = window.L;
  if (!container || !leaflet) return;
  const objectIdPattern = /^[\da-f]{24}$/i;

  function readMarkers(value) {
    let markers;
    try {
      markers = JSON.parse(value);
    } catch {
      return [];
    }
    if (!Array.isArray(markers)) return [];

    return markers.filter((marker) => marker &&
      Number.isFinite(marker.latitude) && Math.abs(marker.latitude) <= 90 &&
      Number.isFinite(marker.longitude) && Math.abs(marker.longitude) <= 180 &&
      typeof marker.name === 'string' && typeof marker.city === 'string' &&
      typeof marker.state === 'string' && typeof marker.skillLevel === 'string' &&
      Array.isArray(marker.instruments) && marker.instruments.every((instrument) => typeof instrument === 'string'));
  }

  const musicians = readMarkers(container.dataset.musicians);
  const map = leaflet.map(container, { scrollWheelZoom: false });
  const positions = [];

  for (const musician of musicians) {
    const position = [musician.latitude, musician.longitude];
    positions.push(position);

    const popup = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = musician.name;
    popup.append(name);

    const details = [
      [musician.city, musician.state].filter(Boolean).join(', '),
      musician.instruments.length ? `Instruments: ${musician.instruments.join(', ')}` : '',
      musician.skillLevel ? `Skill level: ${musician.skillLevel}` : ''
    ];
    for (const detail of details.filter(Boolean)) {
      const line = document.createElement('div');
      line.textContent = detail;
      popup.append(line);
    }

    if (typeof musician.id === 'string' && objectIdPattern.test(musician.id)) {
      const actions = document.createElement('div');
      const profileLink = document.createElement('a');
      profileLink.href = `/profile/${musician.id}`;
      profileLink.textContent = 'View Profile';
      actions.append(profileLink);
      popup.append(actions);
    }

    leaflet.marker(position, { alt: musician.name }).bindPopup(popup).addTo(map);
  }

  if (positions.length > 1) {
    map.fitBounds(positions, { padding: [24, 24], maxZoom: 13 });
  } else if (positions.length === 1) {
    map.setView(positions[0], 13);
  } else {
    map.setView([40.75, -74.1], 11);
  }

  leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
  }).addTo(map);
})();
