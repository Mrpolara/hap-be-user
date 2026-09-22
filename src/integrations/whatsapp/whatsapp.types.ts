// src/integrations/whatsapp/whatsapp.types.ts

export interface WhatsAppSendOtpRequest {
    phoneNumber: string;
    otp: string;
}

export interface WhatsAppSendMessageResponse {
    messaging_product: 'whatsapp';
    contacts?: Array<{
        input: string;
        wa_id: string;
    }>;
    messages: Array<{
        id: string;
    }>;
}

export interface WhatsAppApiErrorResponse {
    error?: {
        message?: string;
        type?: string;
        code?: number;
        error_subcode?: number;
        fbtrace_id?: string;
    };
}

export interface WhatsAppSendOtpResult {
    messageId: string;
    whatsappUserId?: string;
}
