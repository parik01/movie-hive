# Optional manual source

LordFilm is off by default. The backend environment variable
`MOVIE_HIVE_LORDFILM_AUTHORIZED_IDS` accepts a comma-separated list of exact
catalog IDs for content that the operator is authorized to stream. Do not
configure IDs without confirming rights and source authorization. The playback
API advertises the manual option only for those titles and enforces the same
restriction on explicit selection. It is not considered for automatic fallback.
Existing trusted-stream checks and other providers remain unchanged.

Deploy the frontend and backend together. Verify playback with an authorized
test asset before enabling the option for users. An HTTP 200 from the source
homepage does not establish playback compatibility.
