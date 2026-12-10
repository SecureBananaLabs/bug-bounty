export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Body-parser rejects malformed JSON with a 400-typed error; surface it as a
  // client error instead of a generic 500.
  if (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload"
    });
  }

  console.error("Unhandled API error:", err);
  return res.status(500).json({
    success: false,
    message: "Unexpected server error"
  });
}
