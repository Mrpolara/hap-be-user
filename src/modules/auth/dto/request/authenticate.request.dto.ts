// src/modules/auth/dto/authenticate.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AuthenticateDto {
    /**
     * Firebase ID token obtained by the client after successful
     * Firebase authentication.
     */
    @ApiProperty({
        description:
            'Firebase ID token obtained from Firebase after successful authentication.',
        example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    @IsString()
    @IsNotEmpty()
    idToken: string;
}
