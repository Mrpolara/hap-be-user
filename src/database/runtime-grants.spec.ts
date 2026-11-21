import { runtimeRoleFromDatabaseUrl } from './runtime-grants';

describe('runtimeRoleFromDatabaseUrl', () => {
    it('reads the username and ignores the password', () => {
        expect(
            runtimeRoleFromDatabaseUrl(
                'postgresql://hap_app:secret@127.0.0.1:5432/hap_development',
            ),
        ).toBe('hap_app');
    });

    it('returns undefined when the URL has no username', () => {
        expect(
            runtimeRoleFromDatabaseUrl(
                'postgresql://127.0.0.1:5432/hap_development',
            ),
        ).toBeUndefined();
    });

    it('rejects a role name that is not a plain identifier', () => {
        expect(() =>
            runtimeRoleFromDatabaseUrl(
                'postgresql://hap-app:secret@127.0.0.1:5432/hap_development',
            ),
        ).toThrow('safe SQL identifier');
    });
});
