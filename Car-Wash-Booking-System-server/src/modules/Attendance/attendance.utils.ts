const earthRadiusMeters = 6_371_000;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const distanceBetweenCoordinatesMeters = (
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
) => {
  const deltaLatitude = radians(latitudeB - latitudeA);
  const deltaLongitude = radians(longitudeB - longitudeA);
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(radians(latitudeA)) *
      Math.cos(radians(latitudeB)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
};

export const isWithinAttendanceGeofence = (distanceMeters: number) =>
  Number.isFinite(distanceMeters) && distanceMeters <= 150;
