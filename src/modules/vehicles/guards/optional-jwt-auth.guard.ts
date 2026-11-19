import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/*
 * Public discovery stays anonymous when no credential is sent.
 * A presented Authorization header must be a valid access token. A bad
 * token is rejected so the caller is not silently treated as anonymous.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
    canActivate(context: ExecutionContext) {
        const header = context.switchToHttp().getRequest<{
            headers: { authorization?: string | string[] };
        }>().headers.authorization;
        if (header === undefined || header === '') return true;
        return super.canActivate(context);
    }
}
