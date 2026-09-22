// src/integrations/whatsapp/whatsapp.service.ts

import {
    BadGatewayException,
    Inject,
    Injectable,
    ServiceUnavailableException,
} from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

import { whatsappConfig } from './whatsapp.config';
import {
    WHATSAPP_GRAPH_API_BASE_URL,
    WHATSAPP_OTP_BUTTON_INDEX,
    WHATSAPP_OTP_BUTTON_SUB_TYPE,
} from './whatsapp.constants';

import type { PhoneNumber } from 'libphonenumber-js';
import type { ConfigType } from '@nestjs/config';
import type {
    WhatsAppApiErrorResponse,
    WhatsAppSendMessageResponse,
    WhatsAppSendOtpRequest,
    WhatsAppSendOtpResult,
} from './whatsapp.types';

@Injectable()
export class WhatsAppService {
    constructor(
        @Inject(whatsappConfig.KEY)
        private readonly config: ConfigType<typeof whatsappConfig>,

        @InjectPinoLogger(WhatsAppService.name)
        private readonly logger: PinoLogger,
    ) {}

    async sendAuthenticationOtp(
        request: WhatsAppSendOtpRequest,
    ): Promise<WhatsAppSendOtpResult> {
        const phoneNumber = this.normalizePhoneNumber(request.phoneNumber);

        this.validateOtp(request.otp);

        const phoneNumberId = this.getRequiredConfig(
            this.config.phoneNumberId,
            'META_PHONE_NUMBER_ID',
        );

        const accessToken = this.getRequiredConfig(
            this.config.accessToken,
            'META_ACCESS_TOKEN',
        );

        const templateName = this.getRequiredConfig(
            this.config.otpTemplateName,
            'META_WHATSAPP_OTP_TEMPLATE_NAME',
        );

        const templateLanguage = this.config.otpTemplateLanguage;

        const graphApiVersion = this.config.graphApiVersion;

        const url =
            `${WHATSAPP_GRAPH_API_BASE_URL}/` +
            `${graphApiVersion}/` +
            `${phoneNumberId}/messages`;

        const body = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: phoneNumber,
            type: 'template',
            template: {
                name: templateName,
                language: {
                    code: templateLanguage,
                },
                components: [
                    {
                        type: 'body',
                        parameters: [
                            {
                                type: 'text',
                                text: request.otp,
                            },
                        ],
                    },
                    {
                        type: 'button',
                        sub_type: WHATSAPP_OTP_BUTTON_SUB_TYPE,
                        index: WHATSAPP_OTP_BUTTON_INDEX,
                        parameters: [
                            {
                                type: 'text',
                                text: request.otp,
                            },
                        ],
                    },
                ],
            },
        };

        let response: Response;

        try {
            response = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(10_000),
            });
        } catch (error: unknown) {
            this.logger.error(
                {
                    err: error,
                    phoneNumber,
                },
                'WhatsApp API request failed',
            );

            throw new ServiceUnavailableException(
                'WhatsApp service is currently unavailable',
            );
        }

        const responseBody: unknown = await this.parseResponseBody(response);

        if (!response.ok) {
            this.logger.error(
                {
                    phoneNumber,
                    statusCode: response.status,
                    response: this.sanitizeErrorResponse(responseBody),
                },
                'WhatsApp API returned an error',
            );

            throw new BadGatewayException('Unable to send WhatsApp OTP');
        }

        const data = this.parseSuccessResponse(responseBody);

        const message = data.messages[0];

        if (!message?.id) {
            this.logger.error(
                {
                    phoneNumber,
                    response: data,
                },
                'WhatsApp API returned no message ID',
            );

            throw new BadGatewayException(
                'WhatsApp OTP delivery could not be confirmed',
            );
        }

        return {
            messageId: message.id,
            whatsappUserId: data.contacts?.[0]?.wa_id,
        };
    }

    private normalizePhoneNumber(value: string): string {
        const parsed: PhoneNumber | undefined =
            parsePhoneNumberFromString(value);

        if (!parsed || !parsed.isValid()) {
            throw new BadGatewayException('Invalid WhatsApp phone number');
        }

        return parsed.number.replace('+', '');
    }

    private validateOtp(otp: string): void {
        if (!/^\d{6}$/.test(otp)) {
            throw new BadGatewayException(
                'WhatsApp OTP must be a 6-digit code',
            );
        }
    }

    private getRequiredConfig(value: string | undefined, name: string): string {
        if (!value) {
            throw new Error(`${name} is not configured`);
        }

        return value;
    }

    private async parseResponseBody(response: Response): Promise<unknown> {
        try {
            return await response.json();
        } catch {
            return null;
        }
    }

    private parseSuccessResponse(value: unknown): WhatsAppSendMessageResponse {
        if (
            typeof value !== 'object' ||
            value === null ||
            !('messages' in value) ||
            !Array.isArray(value.messages)
        ) {
            throw new BadGatewayException('Invalid response from WhatsApp API');
        }

        const response = value as WhatsAppSendMessageResponse;

        return response;
    }

    private sanitizeErrorResponse(value: unknown): unknown {
        if (typeof value !== 'object' || value === null) {
            return value;
        }

        const body = value as WhatsAppApiErrorResponse;

        if (!body.error) {
            return value;
        }

        return {
            error: {
                type: body.error.type,
                code: body.error.code,
                error_subcode: body.error.error_subcode,
                fbtrace_id: body.error.fbtrace_id,
            },
        };
    }
}
