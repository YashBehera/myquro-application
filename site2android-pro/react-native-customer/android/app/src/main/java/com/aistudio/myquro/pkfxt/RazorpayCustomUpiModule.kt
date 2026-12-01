package com.aistudio.myquro.pkfxt

import android.app.Activity
import android.content.Intent
import android.webkit.WebView
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.razorpay.PaymentData
import com.razorpay.PaymentResultWithDataListener
import com.razorpay.Razorpay
import org.json.JSONObject

class RazorpayCustomUpiModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), ActivityEventListener {

    private var pendingPromise: Promise? = null
    private var razorpayInstance: Razorpay? = null

    init {
        reactContext.addActivityEventListener(this)
    }

    override fun getName(): String = "RazorpayCustomUpi"

    @ReactMethod
    fun submitUpiIntent(optionsMap: ReadableMap, promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Current activity is null")
            return
        }

        val keyId = if (optionsMap.hasKey("key")) optionsMap.getString("key") else null
        if (keyId.isNullOrBlank()) {
            promise.reject("MISSING_KEY", "Razorpay key is required")
            return
        }

        // Reject any stale pending promise before starting a new payment
        pendingPromise?.reject("CANCELLED", "Superseded by a new payment request")
        pendingPromise = promise

        val payload = readableMapToJson(optionsMap)
        payload.remove("key")

        activity.runOnUiThread {
            try {
                val webView = WebView(activity)
                val rzp = Razorpay(activity, keyId)
                rzp.setWebView(webView)
                razorpayInstance = rzp

                rzp.submit(payload, object : PaymentResultWithDataListener {
                    override fun onPaymentSuccess(razorpayPaymentId: String?, paymentData: PaymentData?) {
                        val p = pendingPromise ?: return
                        pendingPromise = null
                        razorpayInstance = null

                        val result = Arguments.createMap().apply {
                            putString("razorpay_payment_id", paymentData?.paymentId ?: razorpayPaymentId ?: "")
                            putString("razorpay_order_id", paymentData?.orderId ?: payload.optString("order_id", ""))
                            putString("razorpay_signature", paymentData?.signature ?: "")
                        }
                        p.resolve(result)
                    }

                    override fun onPaymentError(code: Int, response: String?, paymentData: PaymentData?) {
                        val p = pendingPromise ?: return
                        pendingPromise = null
                        razorpayInstance = null

                        val msg = response?.takeIf { it.isNotBlank() } ?: "Payment failed (code $code)"
                        p.reject("RAZORPAY_ERROR_$code", msg)
                    }
                })
            } catch (e: Exception) {
                val p = pendingPromise
                pendingPromise = null
                razorpayInstance = null
                p?.reject("RAZORPAY_INIT_ERROR", e.message ?: "Failed to launch UPI intent", e)
            }
        }
    }

    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        try {
            razorpayInstance?.onActivityResult(requestCode, resultCode, data)
        } catch (_: Exception) {
        }
    }

    override fun onNewIntent(intent: Intent) {
        // No-op
    }

    private fun readableMapToJson(map: ReadableMap): JSONObject {
        val json = JSONObject()
        val iterator = map.keySetIterator()
        while (iterator.hasNextKey()) {
            val key = iterator.nextKey()
            when (map.getType(key)) {
                ReadableType.Null -> json.put(key, JSONObject.NULL)
                ReadableType.Boolean -> json.put(key, map.getBoolean(key))
                ReadableType.Number -> json.put(key, map.getDouble(key).let {
                    if (it == it.toLong().toDouble()) it.toLong() else it
                })
                ReadableType.String -> json.put(key, map.getString(key))
                ReadableType.Map -> map.getMap(key)?.let { json.put(key, readableMapToJson(it)) }
                else -> {}
            }
        }
        return json
    }
}
