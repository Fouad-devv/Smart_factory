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
 * Stateless Odoo JSON-RPC client using /jsonrpc (service=common/object).
 * Each model call passes uid + password directly — no session cookie required.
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
        var transport = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        transport.setConnectTimeout(2000);
        transport.setReadTimeout(5000);
        this.restClient = RestClient.builder().requestFactory(transport)
            .baseUrl("http://" + host + ":" + port)
            .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
            .build();
    }

    // ── Authentication ────────────────────────────────────────

    public synchronized int authenticate() {
        if (uid != null) return uid;

        // Stateless authenticate: service=common, method=authenticate
        // args = [db, login, password, {}]
        ArrayNode args = mapper.createArrayNode();
        args.add(database);
        args.add(username);
        args.add(password);
        args.add(mapper.createObjectNode());

        JsonNode result = rpc("common", "authenticate", args);

        if (result == null || result.isNull() || !result.isInt()) {
            throw new OdooCallException(
                "Odoo authentication failed for user '" + username +
                "' on db '" + database + "' — check credentials", null);
        }
        uid = result.asInt();
        log.info("Authenticated to Odoo as uid={}", uid);
        return uid;
    }

    public void invalidateSession() {
        uid = null;
    }

    // ── Generic model call ────────────────────────────────────

    public JsonNode callModel(String model, String method, List<Object> args, Map<String, Object> kwargs) {
        int currentUid = authenticate();

        // Stateless execute_kw: service=object, method=execute_kw
        // args = [db, uid, password, model, method, methodArgs, kwargs]
        ArrayNode rpcArgs = mapper.createArrayNode();
        rpcArgs.add(database);
        rpcArgs.add(currentUid);
        rpcArgs.add(password);
        rpcArgs.add(model);
        rpcArgs.add(method);
        rpcArgs.add(mapper.valueToTree(args));
        rpcArgs.add(mapper.valueToTree(kwargs));

        try {
            return rpc("object", "execute_kw", rpcArgs);
        } catch (OdooCallException e) {
            // Invalidate uid and retry once (handles server restart)
            log.warn("Odoo call failed — invalidating uid and retrying: {}", e.getMessage());
            invalidateSession();
            currentUid = authenticate();
            rpcArgs.set(1, mapper.valueToTree(currentUid));
            return rpc("object", "execute_kw", rpcArgs);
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

    // ── Internal JSON-RPC helper ──────────────────────────────

    private JsonNode rpc(String service, String method, ArrayNode args) {
        try {
            ObjectNode rpcParams = mapper.createObjectNode();
            rpcParams.put("service", service);
            rpcParams.put("method",  method);
            rpcParams.set("args",    args);

            ObjectNode body = mapper.createObjectNode();
            body.put("jsonrpc", "2.0");
            body.put("method",  "call");
            body.put("id",      1);
            body.set("params",  rpcParams);

            String response = restClient.post()
                .uri("/jsonrpc")
                .body(body.toString())
                .retrieve()
                .body(String.class);

            JsonNode root = mapper.readTree(response);
            if (root.has("error")) {
                throw new OdooCallException(
                    "Odoo RPC error [" + service + "." + method + "]: " +
                    root.get("error").toString(), null);
            }
            return root.get("result");
        } catch (OdooCallException e) {
            throw e;
        } catch (Exception e) {
            throw new OdooCallException("JSON-RPC call failed [" + service + "." + method + "]", e);
        }
    }
}
