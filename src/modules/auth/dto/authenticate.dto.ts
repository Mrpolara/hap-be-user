// src/modules/auth/dto/authenticate.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AuthenticateDto {
    /**
     * Firebase ID token issued after successful authentication.
     */
    @ApiProperty({
        description: 'Firebase ID token used to authenticate the user.',
        example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    @IsString()
    @IsNotEmpty()
    idToken: string;
}
