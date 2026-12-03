// Vercel Serverless Function: /api/reviews
// Obtiene resenas reales de Google Places, filtra 4-5 estrellas, cachea 6h.
function emptyResponse(res, error) {
  res.setHeader('Cache-Control', 's-maxage=300');
  return res.status(200).json({ error, reviews: [] });
}

export default async function handler(req, res) {
  const API_KEY = process.env.GOOGLE_PLACES_API_KEY;
  const PLACE_ID = 'ChIJieEWLrr_0YURXs1BpLWBJhc'; // INSTINTO, Roma Norte

  if (!API_KEY) {
    // 200 (no 500) para que Google no lo reporte como error de servidor; la landing ignora la seccion si no hay resenas.
    return emptyResponse(res, 'Falta GOOGLE_PLACES_API_KEY en variables de entorno de Vercel');
  }

  try {
    // Places API (New): GET /v1/places/{id} con field mask
    const url = `https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=es`;
    const r = await fetch(url, {
      headers: {
        'X-Goog-Api-Key': API_KEY,
        'X-Goog-FieldMask': 'rating,userRatingCount,reviews'
      }
    });
    const result = await r.json();

    if (!r.ok) {
      const msg = (result.error && (result.error.status || result.error.message)) || r.status;
      return emptyResponse(res, 'Google Places respondio: ' + msg);
    }

    const allReviews = result.reviews || [];

    // Solo 4 y 5 estrellas, ordenadas por mas recientes
    const filtered = allReviews
      .filter(rv => rv.rating >= 4)
      .sort((a, b) => new Date(b.publishTime) - new Date(a.publishTime))
      .slice(0, 8)
      .map(rv => ({
        author: rv.authorAttribution && rv.authorAttribution.displayName,
        rating: rv.rating,
        text: (rv.text && rv.text.text) || (rv.originalText && rv.originalText.text) || '',
        relativeTime: rv.relativePublishTimeDescription,
        profilePhoto: (rv.authorAttribution && rv.authorAttribution.photoUri) || null
      }));

    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate'); // 6h cache
    return res.status(200).json({
      overallRating: result.rating,
      totalRatings: result.userRatingCount,
      reviews: filtered
    });
  } catch (err) {
    return emptyResponse(res, 'Error interno: ' + err.message);
  }
}
