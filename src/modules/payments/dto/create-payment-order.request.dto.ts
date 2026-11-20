/*
 * Order create takes no amount. The server uses the booking total.
 * Unknown fields, including amount, are rejected by the validation pipe.
 */
export class CreatePaymentOrderRequestDto {}
