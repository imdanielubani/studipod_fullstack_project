import { BODY_LIMIT_BYTES, routeBodyLimit } from './bootstrap';
import { IMPORT_LIMITS } from './modules/admin/catalogue/imports/catalogue-import-rules';

describe('routeBodyLimit', () => {
  it('raises the limit only for POST /admin/catalogue/imports', () => {
    expect(BODY_LIMIT_BYTES).toBe(1024 * 1024);
    expect(routeBodyLimit('POST', '/api/v1/admin/catalogue/imports', 'api')).toBe(
      IMPORT_LIMITS.bodyBytes,
    );
    expect(routeBodyLimit(['POST'], '/api/v1/admin/catalogue/imports/', 'api')).toBe(
      IMPORT_LIMITS.bodyBytes,
    );
    expect(routeBodyLimit('GET', '/api/v1/admin/catalogue/imports', 'api')).toBeUndefined();
    expect(routeBodyLimit('POST', '/api/v1/admin/catalogue/exams', 'api')).toBeUndefined();
    expect(routeBodyLimit('POST', '/v1/admin/catalogue/imports', 'api')).toBeUndefined();
  });
});
