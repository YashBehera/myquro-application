import * as Location from 'expo-location';
import { OLA_MAPS_API_KEY } from '../config';

export interface AutocompleteSuggestion {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  lat?: number;
  lng?: number;
}

/**
 * Fetch autocomplete suggestions as the user types (Using Ola Maps API)
 */
export const fetchPlaceSuggestions = async (input: string): Promise<AutocompleteSuggestion[]> => {
  if (!input || input.trim().length < 2) return [];
  
  if (!OLA_MAPS_API_KEY || (OLA_MAPS_API_KEY as string) === 'YOUR_OLA_MAPS_API_KEY') {
    throw new Error("Ola Maps API Key is missing.");
  }
  
  const url = `https://api.olamaps.io/places/v1/autocomplete?input=${encodeURIComponent(input)}&api_key=${OLA_MAPS_API_KEY}`;
  try {
    const res = await fetch(url, {
      headers: {
        'X-Request-Id': `auto-${Date.now()}`
      }
    });
    const data = await res.json();
    if (Array.isArray(data.predictions)) {
      return data.predictions.map((p: any) => ({
        placeId: p.place_id || p.reference || String(Math.random()),
        description: p.description || '',
        mainText: p.structured_formatting?.main_text || p.description || '',
        secondaryText: p.structured_formatting?.secondary_text || '',
        lat: p.geometry?.location?.lat,
        lng: p.geometry?.location?.lng,
      }));
    } else {
      console.log("Ola Maps Autocomplete API response:", data);
      return [];
    }
  } catch (error) {
    console.error("Autocomplete fetch failed:", error);
    return [];
  }
};

/**
 * Dynamically extract city/municipality name from any formatted address string
 * with NO hardcoding of any city or state names.
 * Standard formatted addresses adhere to the geographical hierarchy:
 * [Street / POI / Sublocality ...], [City / Town], [State / Province], [Postal Code], [Country]
 */
export const extractCityFromFormattedAddress = (address?: string | null): string => {
  if (!address) return '';
  const rawSegments = String(address)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSegments.length === 0) return '';
  if (rawSegments.length === 1) return rawSegments[0];

  const hasCountry = rawSegments.some((seg) => /^(india|bharat)$/i.test(seg.trim()));
  const hasPin = rawSegments.some((seg) => /\b\d{5,7}\b/.test(seg));

  // Filter out pure country and pure postal code tokens
  const nonCountryOrPin = rawSegments.filter((seg) => {
    const isPinOnly = /^\d{5,7}$/.test(seg.replace(/\s/g, ''));
    const isCountryOnly = /^(india|bharat)$/i.test(seg);
    return !isPinOnly && !isCountryOnly;
  });

  if (nonCountryOrPin.length === 0) return rawSegments[0];
  if (nonCountryOrPin.length === 1) return nonCountryOrPin[0];

  // Clean trailing postal code from segments if attached
  const cleanedSegments = nonCountryOrPin
    .map((seg) => seg.replace(/\b\d{5,7}\b/g, '').trim())
    .filter(Boolean);

  if (cleanedSegments.length === 1) return cleanedSegments[0];

  if (hasCountry || hasPin) {
    const candidateCity = cleanedSegments[cleanedSegments.length - 2];
    return candidateCity.replace(/\s*\([^)]*\)/g, '').trim();
  } else {
    const candidateCity = cleanedSegments[cleanedSegments.length - 1];
    return candidateCity.replace(/\s*\([^)]*\)/g, '').trim();
  }
};

/**
 * Resolve exact coordinates (lat/lng) from Ola Place ID (Using Ola Maps API)
 */
export const getCoordsFromPlaceId = async (
  placeId: string
): Promise<{ lat: number; lng: number; city?: string; address?: string } | null> => {
  if (!OLA_MAPS_API_KEY || (OLA_MAPS_API_KEY as string) === 'YOUR_OLA_MAPS_API_KEY') {
    throw new Error("Ola Maps API Key is missing.");
  }

  const url = `https://api.olamaps.io/places/v1/details?place_id=${placeId}&api_key=${OLA_MAPS_API_KEY}`;
  try {
    const res = await fetch(url, {
      headers: {
        'X-Request-Id': `details-${Date.now()}`
      }
    });
    const data = await res.json();
    if (data.status?.toLowerCase() === 'ok' && data.result?.geometry?.location) {
      const { lat, lng } = data.result.geometry.location;
      const addressComponents = data.result.address_components || [];
      const localityComp = addressComponents.find((c: any) => c.types?.includes("locality"));
      const admin2Comp = addressComponents.find((c: any) => c.types?.includes("administrative_area_level_2"));
      const admin3Comp = addressComponents.find((c: any) => c.types?.includes("administrative_area_level_3"));

      let city = localityComp?.long_name || admin2Comp?.long_name || admin3Comp?.long_name || '';
      if (city) {
        city = city.replace(/\s*\([^)]*\)/g, '').trim();
      }

      return {
        lat,
        lng,
        city: city || extractCityFromFormattedAddress(data.result.formatted_address),
        address: data.result.formatted_address,
      };
    }
  } catch (error) {
    console.error("Place details fetch failed:", error);
  }
  return null;
};

/**
 * Sanitize verbose POI names, keywords, or marketing descriptions into clean, single-line location labels.
 */
export const cleanLocationLabel = (name?: string): string => {
  if (!name) return 'Home';
  let cleaned = name.trim();
  // Strip pipe marketing slogans e.g. "Lilac Women Wellness Centre | Best Rehab | Bhubaneswar" -> "Lilac Women Wellness Centre"
  if (cleaned.includes('|')) {
    cleaned = cleaned.split('|')[0].trim();
  }
  // Strip dash marketing or secondary phrases
  if (cleaned.includes(' - ')) {
    cleaned = cleaned.split(' - ')[0].trim();
  } else if (cleaned.includes(' – ')) {
    cleaned = cleaned.split(' – ')[0].trim();
  }
  // Strip comma secondary descriptions if overly verbose
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0 && parts[0].length >= 3) {
      cleaned = parts[0];
    }
  }
  // Keep punchy and prevent multi-line overflow (max ~28 chars)
  if (cleaned.length > 28) {
    const words = cleaned.split(' ');
    let shortName = '';
    for (const w of words) {
      if ((shortName ? `${shortName} ${w}` : w).length <= 26) {
        shortName = shortName ? `${shortName} ${w}` : w;
      } else {
        break;
      }
    }
    cleaned = shortName && shortName.length >= 4 ? shortName : cleaned.slice(0, 26).trim();
  }
  return cleaned || 'Home';
};

export interface ReverseGeocodeResult {
  label: string;
  address: string;
  city?: string;
}

/**
 * Reverse Geocode: Convert coordinates to readable neighborhood/city names and formatted address (Using Ola Maps API)
 */
export const reverseGeocode = async (lat: number, lng: number): Promise<ReverseGeocodeResult | null> => {
  if (!OLA_MAPS_API_KEY || (OLA_MAPS_API_KEY as string) === 'YOUR_OLA_MAPS_API_KEY') {
    throw new Error("Ola Maps API Key is missing.");
  }

  const url = `https://api.olamaps.io/places/v1/reverse-geocode?latlng=${lat},${lng}&api_key=${OLA_MAPS_API_KEY}`;
  try {
    const res = await fetch(url, {
      headers: {
        'X-Request-Id': `rev-${Date.now()}`
      }
    });
    const data = await res.json();
    const status = data.status?.toLowerCase();
    const results = data.results || data.geocodingResults;
    if ((status === 'ok' || status === 'success') && Array.isArray(results) && results.length > 0) {
      const result = results[0];
      const addressComponents = result.address_components || [];
      const sublocality = addressComponents.find((c: any) => c.types?.includes("sublocality") || c.types?.includes("neighborhood"));
      const locality = addressComponents.find((c: any) => c.types?.includes("locality"));
      const admin2 = addressComponents.find((c: any) => c.types?.includes("administrative_area_level_2"));
      const admin3 = addressComponents.find((c: any) => c.types?.includes("administrative_area_level_3"));

      let city = locality?.long_name || admin2?.long_name || admin3?.long_name || '';
      if (city) {
        city = city.replace(/\s*\([^)]*\)/g, '').trim();
      }

      const rawLabel = result.name || (sublocality ? sublocality.long_name : (locality ? locality.long_name : "Current Location"));
      const label = cleanLocationLabel(rawLabel);
      const address = result.formatted_address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      if (!city) {
        city = extractCityFromFormattedAddress(address);
      }
      return { label, address, city };
    }
  } catch (error) {
    console.error("Ola Maps reverse geocoding failed:", error);
  }
  return null;
};

/**
 * Detect user's current GPS location and reverse-geocode using Ola Maps
 */
export const detectCurrentLocationWithOla = async (): Promise<{
  label: string;
  address: string;
  city?: string;
  latitude: number;
  longitude: number;
}> => {
  let latitude = 0;
  let longitude = 0;

  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      let loc: Location.LocationObject | null = null;
      try {
        loc = await Location.getLastKnownPositionAsync({});
      } catch (e) {
        console.warn('getLastKnownPositionAsync error:', e);
      }

      if (!loc) {
        try {
          const gpsPromise = Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          const timeoutPromise = new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), 3500)
          );
          loc = await Promise.race([gpsPromise, timeoutPromise]);
        } catch (e) {
          console.warn('getCurrentPositionAsync error:', e);
        }
      }

      if (loc?.coords) {
        latitude = loc.coords.latitude;
        longitude = loc.coords.longitude;
      }
    }
  } catch (err) {
    console.warn('Error fetching GPS hardware position:', err);
  }

  // Reverse geocode via Ola Maps
  try {
    const olaInfo = await reverseGeocode(latitude, longitude);
    if (olaInfo && olaInfo.label && olaInfo.address) {
      return {
        label: olaInfo.label,
        address: olaInfo.address,
        city: olaInfo.city || extractCityFromFormattedAddress(olaInfo.address),
        latitude,
        longitude,
      };
    }
  } catch (err) {
    console.warn('Ola reverseGeocode error in detectCurrentLocationWithOla:', err);
  }

  // Fallback reverse geocode via expo-location if network endpoint is unreachable
  try {
    const [expoGeo] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (expoGeo) {
      const label = expoGeo.name || expoGeo.subregion || expoGeo.street || 'Current Location';
      const city = expoGeo.city || expoGeo.subregion || expoGeo.district || '';
      const address = `${expoGeo.name ? expoGeo.name + ', ' : ''}${expoGeo.street ? expoGeo.street + ', ' : ''}${expoGeo.subregion || expoGeo.city || ''}, ${expoGeo.region || ''} ${expoGeo.postalCode || ''}`.trim();
      return {
        label,
        address: address || (latitude && longitude ? `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` : ''),
        city: city || extractCityFromFormattedAddress(address),
        latitude,
        longitude,
      };
    }
  } catch (err) {
    console.warn('Expo reverseGeocodeAsync error in detectCurrentLocationWithOla:', err);
  }

  return {
    label: 'Current Location',
    address: latitude && longitude ? `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` : '',
    city: '',
    latitude,
    longitude,
  };
};
