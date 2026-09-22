// src/integrations/whatsapp/whatsapp.config.ts

import { registerAs } from '@nestjs/config';

import { WHATSAPP_DEFAULT_GRAPH_API_VERSION } from './whatsapp.constants';

export const whatsappConfig = registerAs('whatsapp', () => ({
    graphApiVersion:
        process.env.META_GRAPH_API_VERSION ??
        WHATSAPP_DEFAULT_GRAPH_API_VERSION,

    phoneNumberId: process.env.META_PHONE_NUMBER_ID,

    whatsappBusinessAccountId: process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID,

    appId: process.env.META_APP_ID,

    appSecret: process.env.META_APP_SECRET,

    accessToken: process.env.META_ACCESS_TOKEN,

    otpTemplateName: process.env.META_WHATSAPP_OTP_TEMPLATE_NAME,

    otpTemplateLanguage:
        process.env.META_WHATSAPP_OTP_TEMPLATE_LANGUAGE ?? 'en_US',
}));
