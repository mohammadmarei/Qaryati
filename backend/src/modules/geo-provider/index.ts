// Public API of the geo-provider module. Other modules import from here only.
export * from './geo-provider.module';
export { GeoService, type PlaceSearchResult, type ElevationResult, type GeoStatus } from './geo.service';
export type { GeoPlace, GeoPoint } from './geo-provider.port';
export { GeoProviderUnavailableError } from './geo-errors';
export { PALESTINE_BOUNDS, isInPalestine } from './geo-region';
