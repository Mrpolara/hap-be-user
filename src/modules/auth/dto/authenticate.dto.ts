// src/modules/auth/dto/authenticate.dto.ts

import { IsNotEmpty, IsString } from 'class-validator';

export class AuthenticateDto {
    @IsString()
    @IsNotEmpty()
    idToken: string;
}
