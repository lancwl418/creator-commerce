import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * Signs the sales token for the promo design tool (HS256 JWT).
 * Secret = PROMO_EMBED_SECRET, shared with the design tool. Server side only.
 */
public final class PromoTokenSigner {
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    private final byte[] secret;

    public PromoTokenSigner(String secret) {
        if (secret == null || secret.length() < 16) {
            throw new IllegalArgumentException("PROMO_EMBED_SECRET must be at least 16 characters");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    /**
     * @param salesId    stable id of the sales rep in your system (becomes "sub")
     * @param salesName  display name, may be null
     * @param org        tenant / company id, may be null (defaults to "default")
     * @param ttlSeconds lifetime, at most 24h; 8h (28800) suggested
     */
    public String sign(String salesId, String salesName, String org, long ttlSeconds) {
        long now = System.currentTimeMillis() / 1000L;
        long exp = now + Math.min(ttlSeconds, 24L * 60 * 60);

        StringBuilder payload = new StringBuilder("{");
        payload.append("\"sub\":").append(json(salesId));
        if (salesName != null) payload.append(",\"name\":").append(json(salesName));
        if (org != null) payload.append(",\"org\":").append(json(org));
        payload.append(",\"iat\":").append(now).append(",\"exp\":").append(exp).append('}');

        String header = b64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}");
        String body = b64(payload.toString());
        String signingInput = header + "." + body;
        return signingInput + "." + B64.encodeToString(hmac(signingInput));
    }

    private byte[] hmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private static String b64(String s) {
        return B64.encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }

    /** Minimal JSON string escaping (quotes, backslash, control chars). */
    private static String json(String s) {
        StringBuilder out = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"': out.append("\\\""); break;
                case '\\': out.append("\\\\"); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                default:
                    if (c < 0x20) out.append(String.format("\\u%04x", (int) c));
                    else out.append(c);
            }
        }
        return out.append('"').toString();
    }

    // Example: java PromoTokenSigner <secret> <salesId> [name] [org]
    public static void main(String[] args) {
        PromoTokenSigner signer = new PromoTokenSigner(args[0]);
        System.out.println(signer.sign(args[1], args.length > 2 ? args[2] : null, args.length > 3 ? args[3] : null, 8 * 60 * 60));
    }
}
