declare module 'react-native-razorpay' {
  export interface RazorpaySuccessData {
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    razorpay_signature?: string;
  }

  export interface RazorpayErrorData {
    code: number;
    description: string;
    source?: string;
    step?: string;
    reason?: string;
    metadata?: Record<string, any>;
  }

  export default class RazorpayCheckout {
    static open(
      options: Record<string, any>,
      successCallback?: (data: RazorpaySuccessData) => void,
      errorCallback?: (error: RazorpayErrorData) => void
    ): Promise<RazorpaySuccessData>;
    static onExternalWalletSelection(callback: (data: any) => void): void;
  }
}
