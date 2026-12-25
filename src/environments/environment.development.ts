// Used by `ng serve` / development builds
export const environment = {
  production: false,
  apiBase: 'http://localhost:5261',            // for files served by the API (profile pictures)
  apiUrl: 'http://localhost:5261/api',
  // false = exam pages use the real API (api/exams). Set to true to use fake in-browser data instead.
  mockExams: false,
};
