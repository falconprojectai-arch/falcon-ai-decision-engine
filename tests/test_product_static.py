from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "products" / "json-contract-tester" / "index.html"
APP = ROOT / "products" / "json-contract-tester" / "app.js"
JUNIT = ROOT / "products" / "json-contract-tester" / "junit-export.js"
CSS = ROOT / "products" / "json-contract-tester" / "styles.css"


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.script_sources = []
        self.stylesheets = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "script" and attrs.get("src"):
            self.script_sources.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet":
            self.stylesheets.append(attrs.get("href"))


def test_contract_tester_page_uses_local_assets_and_required_controls():
    source = PAGE.read_text(encoding="utf-8")
    parser = PageParser()
    parser.feed(source)

    assert "JSON Contract Tester" in source
    assert {"schema", "cases", "run", "sample", "download", "download-junit", "results", "status"} <= parser.ids
    assert parser.script_sources == ["junit-export.js", "schema-guard.js", "app.js"]
    assert parser.stylesheets == ["styles.css"]
    assert "script-src 'self'" in source
    assert "Download JSON report" in source
    assert "Download JUnit XML" in source
    assert "inputs stay in this browser" in source
    assert "No data was uploaded." in APP.read_text(encoding="utf-8")


def test_all_runtime_assets_exist_and_remain_local():
    assert APP.is_file()
    assert JUNIT.is_file()
    assert CSS.is_file()

    app = APP.read_text(encoding="utf-8")
    assert "navigator.sendBeacon" not in app
    assert "XMLHttpRequest" not in app
    assert "fetch(" not in app
    assert "window.lastContractReport" in app


def test_sample_has_one_pass_and_three_failures_including_nested_error():
    source = APP.read_text(encoding="utf-8")
    assert "{ok:true,result:'done',meta:{request_id:'req-001',retry_count:0}}" in source
    assert "{ok:true,meta:{request_id:'req-002',retry_count:1}}" in source
    assert "{ok:'yes',result:'done',meta:{request_id:'req-003',retry_count:0}}" in source
    assert "{ok:true,result:'done',meta:{request_id:'req-004',retry_count:'2'}}" in source
    assert "required:['request_id','retry_count']" in source
    assert "additionalProperties:false" in source


def test_free_tester_does_not_publish_unverified_crypto_addresses_or_donation_cta():
    source = PAGE.read_text(encoding="utf-8")

    for stale_payment_detail in (
        "TD8c7KQc1qQrsBZVUF9F7aseZd1RPC9NPq",
        "0xd243c3278707d7bee006e8b3f3105586bbf9667a",
        "USDT",
        "TRC20",
        "BEP20",
        "4 USDT",
        'id="support"',
    ):
        assert stale_payment_detail not in source

    assert "$4 USD reference price; inquiry only; payments are temporarily unavailable" in source
    assert "API & AI-Agent Contract Review" in source


def test_manual_review_page_is_inquiry_only_and_separate_from_live_api():
    review_page = ROOT / "products" / "dev-agent-toolbox" / "payment.html"
    source = review_page.read_text(encoding="utf-8")

    assert "Reference price · one-time" in source
    assert "Payments are paused." in source
    assert "This applies only to the manual $4 human-reviewed service on this page." in source
    assert "The separate automated API is not part of this manual review offer." in source
    assert "technically configured for x402 at $0.10 USDC per batch on Base Mainnet" in source
    assert "No checkout, wallet address, token/network instructions, or payment request is available here." in source
    assert "fixed sample checkout" not in source
    assert "buyer-test.html" not in source
    assert "BUYER_QUICKSTART.md" not in source
    assert "Do not transfer USDC or submit a transaction hash for this service." in source
    assert "No wallet signature or payment is requested." in source
    assert "No manual order is accepted and no payment instructions are being issued." in source
    assert "$4 amount is a reference price, not a request for payment." in source
    assert "Prepare payment confirmation" not in source
    assert 'id="order-ref"' not in source and 'id="txid"' not in source
    assert not re.search(r"0x[a-fA-F0-9]{40}|T[A-Za-z0-9]{33}", source)

    script = ROOT / "products" / "dev-agent-toolbox" / "payment.js"
    result = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True, check=False)
    assert result.returncode == 0, result.stderr



def test_validator_exposes_core_rules_and_error_paths():
    source = APP.read_text(encoding="utf-8")
    for keyword in (
        "required", "properties", "additionalProperties", "items", "enum",
        "const", "minimum", "maximum", "minLength", "maxLength", "pattern",
        "minItems", "maxItems", "Invalid JSON:", "Schema error:",
    ):
        assert keyword in source
    assert "contract-test-report.json" in source
    assert "instancePath" in source and "schemaPath" in source and "sampleIndex" in source


def test_validator_documents_subset_and_prevents_stale_report_download():
    page = PAGE.read_text(encoding="utf-8")
    app = APP.read_text(encoding="utf-8")
    for limitation in (
        "composition (allOf/anyOf/oneOf/not)",
        "no $ref/$defs",
        "boolean schemas",
        "JavaScript regular-expression engine",
        "full JSON Schema specification",
    ):
        assert limitation in page
    assert "window.lastContractReport=null" in app


def test_const_and_enum_compare_json_objects_independent_of_key_order():
    source = APP.read_text(encoding="utf-8")
    assert "function sameJson(a,b)" in source
    assert "sameJson(value,s.const)" in source
    assert "sameJson(v,value)" in source


def test_external_javascript_assets_parse_with_node():
    for source_file in (APP, JUNIT):
        result = subprocess.run(
            ["node", "--check", str(source_file)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode == 0, result.stderr


def test_validator_function_has_intact_signature_and_single_definition():
    source = APP.read_text(encoding="utf-8")
    assert "function check(value,s,path='',schemaPath='#',errors=[])" in source
    assert source.count("function check(value,s,path=") == 1
    assert "function pointerJoin(base,part)" in source
    assert r"replace(/\//g,'~1')" in source
    assert "function issue(errors,instancePath,schemaPath,keyword,message,expected,actual)" in source
    assert "reportVersion:'1.2'" in source


def test_json_pointer_join_escapes_tilde_and_slash():
    source = APP.read_text(encoding="utf-8")
    pointer = re.search(r"function pointerJoin\(base,part\)\{[^}]*\}", source)
    schema = re.search(r"function schemaJoin\(base,part\)\{[^}]*\}", source)
    assert pointer and schema, "Pointer helpers must be present in the application source"
    script = (
        pointer.group(0) + "\n" + schema.group(0) + "\n"
        + "console.log(JSON.stringify(["
        + "pointerJoin('/items','a/b~c'),"
        + "schemaJoin('#/properties','a/b~c')"
        + "]));"
    )
    result = subprocess.run(
        ["node", "-e", script],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == '["/items/a~1b~0c","#/properties/a~1b~0c"]'


def test_junit_export_is_a_local_browser_asset_with_expected_diagnostics():
    source = JUNIT.read_text(encoding="utf-8")
    assert "root.JSONContractTesterJUnit" in source
    assert "buildJUnitXml" in source
    assert "'<testsuites" in source
    assert "sampleIndex" in source
    assert "instancePath" in source
    assert "schemaPath" in source


def test_local_payment_order_ledger_is_browser_only_and_backed_up():
    root = Path(__file__).resolve().parents[1]
    page = (root / "products/dev-agent-toolbox/payment-ledger.html").read_text(encoding="utf-8")
    script = (root / "products/dev-agent-toolbox/ledger.js").read_text(encoding="utf-8")
    assert "Local operator ledger" in page
    assert "not synced or backed up automatically" in page
    assert "Export JSON backup" in page
    assert "Payments remain paused." in page
    assert "does not query Base, verify signatures, or establish settlement" in page
    assert "localStorage" in script
    assert "fpa.payment.orders.v2" in script
    assert "Paid — manually verified" in script
    assert "duplicate=rows.some" in script
    assert "confirmations)<12" in script
    assert 'const VERIFIED_CHAIN_ID=""' in script
    assert 'const VERIFIED_TOKEN_CONTRACT=""' in script
    assert 'const VERIFIED_RECEIVER=""' in script
    assert "Cannot record Paid: the owner-verified chain, token contract, and receiving address are not configured" in script
    assert r"const validAmount=s=>/^\d+(?:\.\d{1,6})?$/.test(s)&&Number(s)>0;" in script
    assert r"Number(confirmations)<12||!note" in script
    assert "0x[a-fA-F0-9]{64}" in script
    result = subprocess.run(["node", "--check", str(root / "products/dev-agent-toolbox/ledger.js")], capture_output=True, text=True, check=False)
    assert result.returncode == 0, result.stderr


def test_worker_order_ledger_is_bound_to_d1_and_payment_rail_is_pinned_and_enabled():
    root = Path(__file__).resolve().parents[1]
    config = json.loads((root / "products/json-contract-tester-api/wrangler.jsonc").read_text(encoding="utf-8"))
    bindings = config.get("d1_databases", [])
    assert config.get("vars", {}).get("PAYMENTS_ENABLED") == "true"
    assert any(
        item.get("binding") == "ORDERS_DB"
        and item.get("database_name") == "falcon-payment-orders"
        and item.get("database_id") == "fde395e0-d748-427f-b32d-43158432e0a2"
        for item in bindings
    )
    routes = (root / "products/json-contract-tester-api/src/orders.js").read_text(encoding="utf-8")
    reconciler = (root / "products/json-contract-tester-api/src/settlement-reconciler.js").read_text(encoding="utf-8")
    assert "const NETWORK = 'eip155:8453';" in reconciler
    assert "const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'.toLowerCase();" in reconciler
    assert "const VERIFIED_BASE_RECEIVER" not in routes
    assert "Manual paid status is disabled" in routes
    assert "Refunded status is disabled" in routes
    assert "found.status==='paid_chain_verified'&&status!=='refund_pending'" in routes
    assert "const USDC_BASE =" not in routes
    assert "const RECEIVER_BASE =" not in routes
