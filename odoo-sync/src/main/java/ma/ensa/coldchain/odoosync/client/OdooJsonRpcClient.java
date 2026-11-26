package ma.ensa.coldchain.odoosync.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Low-level Odoo JSON-RPC 2.0 client.
 * Handles authentication session and all model CRUD operations.
 */
@Component
public class OdooJsonRpcClient {

    private static final Logger log = LoggerFactory.getLogger(OdooJsonRpcClient.class);

    private final RestClient restClient;
    private final ObjectMapper mapper;

    @Value("${odoo.database}") private String database;
    @Value("${odoo.username}") private String username;
    @Value("${odoo.password}") private String password;

    private volatile Integer uid;

    public OdooJsonRpcClient(
            @Value("${odoo.host}") String host,
            @Value("${odoo.port}") int port,
            ObjectMapper mapper) {
        this.mapper = mapper;
        this.restClient = RestClient.builder()
            .baseUrl("http://" + host + ":" + port)
            .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
            .build();
    }

    // ── Authentication ────────────────────────────────────────

    public synchronized int authenticate() {
        if (uid != null) return uid;

        ObjectNode params = mapper.createObjectNode()
            .put("db",       database)
            .put("login",    username)
            .put("password", password);

        JsonNode result = call("/web/dataset/call_kw", "common", "authenticate", params);
        uid = result.asInt();
        log.info("Authenticated to Odoo as uid={}", uid);
        return uid;
    }

    public void invalidateSession() {
        uid = null;
    }

    // ── Generic JSON-RPC call ─────────────────────────────────

    public JsonNode callModel(String model, String method, List<Object> args, Map<String, Object> kwargs) {
        int currentUid = authenticate();

        ObjectNode params = mapper.createObjectNode();
        params.put("model", model);
        params.put("method", method);
        params.set("args", mapper.valueToTree(args));
        params.set("kwargs", mapper.valueToTree(kwargs));

        ObjectNode body = mapper.createObjectNode();
        body.put("jsonrpc", "2.0");
        body.put("method",  "call");
        body.put("id",      1);
        body.set("params",  params);

        try {
            String response = restClient.post()
                .uri("/web/dataset/call_kw")
                .body(body.toString())
                .retrieve()
                .body(String.class);

            JsonNode root = mapper.readTree(response);
            if (root.has("error")) {
                // Session may have expired — retry once after re-auth
                log.warn("Odoo error — invalidating session and retrying: {}", root.get("error"));
                invalidateSession();
                authenticate();
                response = restClient.post()
                    .uri("/web/dataset/call_kw")
                    .body(body.toString())
                    .retrieve()
                    .body(String.class);
                root = mapper.readTree(response);
            }
            return root.get("result");
        } catch (Exception e) {
            invalidateSession();
            throw new OdooCallException("JSON-RPC call failed: " + model + "." + method, e);
        }
    }

    // ── Convenience wrappers ──────────────────────────────────

    public JsonNode searchRead(String model, List<Object> domain, List<String> fields) {
        return callModel(model, "search_read",
            List.of(domain),
            Map.of("fields", fields, "limit", 0));
    }

    public int create(String model, Map<String, Object> values) {
        JsonNode result = callModel(model, "create", List.of(values), Map.of());
        return result.asInt();
    }

    public boolean write(String model, List<Integer> ids, Map<String, Object> values) {
        JsonNode result = callModel(model, "write", List.of(ids, values), Map.of());
        return result.asBoolean();
    }

    public JsonNode actionStockPicking(Map<String, Object> values) {
        return callModel("stock.picking", "do_transfer", List.of(values), Map.of());
    }

    // ── Internal helper ───────────────────────────────────────

    private JsonNode call(String path, String service, String method, ObjectNode params) {
        try {
            ObjectNode body = mapper.createObjectNode();
            body.put("jsonrpc", "2.0");
            body.put("method", "call");
            body.put("id", 1);

            ObjectNode rpcParams = mapper.createObjectNode();
            rpcParams.put("service", service);
            rpcParams.put("method",  method);
            rpcParams.set("args",    params);
            body.set("params", rpcParams);

            String response = restClient.post()
                .uri(path)
                .body(body.toString())
                .retrieve()
                .body(String.class);

            return mapper.readTree(response).get("result");
        } catch (Exception e) {
            throw new OdooCallException("Auth call failed", e);
        }
    }
}
