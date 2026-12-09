import hashlib
import hmac
import json
import unittest
import importlib.util
from pathlib import Path
from datetime import datetime, timezone

spec = importlib.util.spec_from_file_location("collector", Path(__file__).with_name("dfl-live-health-collector.py"))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

class CollectorTest(unittest.TestCase):
    def setUp(self):
        self.now = 1796824800
        self.stamp = datetime.fromtimestamp(self.now-120, timezone.utc).strftime("%a %Y-%m-%d %H:%M:%S UTC")
        self.healthy = {"ActiveState":"inactive", "Result":"success", "ExecMainStatus":"0",
                        "ExecMainExitTimestamp":self.stamp}
    def test_units(self):
        self.assertEqual(c.unit_state(self.healthy, 300, self.now), "ok")
        self.assertEqual(c.unit_state(self.healthy, 60, self.now), "unknown")
        self.assertEqual(c.unit_state({**self.healthy,"ActiveState":"activating"}, 300, self.now), "busy")
        self.assertEqual(c.unit_state({**self.healthy,"Result":"exit-code"}, 300, self.now), "failed")
        self.assertIsNone(c.group_state({"x":300},self.now,lambda _:{"ActiveState":"activating"}))
    def test_session(self):
        for status, body, result in [(200,{"instance":{"instanceName":"dfl-clientes","state":"open"}},"ok"),
            (200,{"instance":{"instanceName":"dfl-clientes","state":"close"}},"unavailable"),
            (200,{"instance":{"instanceName":"dfl-clientes","state":"connecting"}},"transient"),
            (200,{"instance":{"instanceName":"finance","state":"open"}},"unknown"),
            (403,None,"unknown"),(503,None,"unknown"),(None,None,"unknown")]:
            self.assertEqual(c.session_state("fake",lambda *_:(status,body)),result)
        self.assertEqual(c.session_state("",lambda *_:self.fail("unexpected probe")),"unknown")
    def test_signed_receipt_and_retry(self):
        secret="ab"*32
        clock=[float(self.now)]
        published=[]
        probes=[]
        def transport(url,headers,data=None):
            if url==c.SESSION:
                self.assertEqual(headers["apikey"],"fixture")
                probes.append(1)
                return 200,{"instance":{"instanceName":"dfl-clientes","state":"close"}}
            self.assertEqual(url,c.RECEIPT)
            self.assertNotIn("apikey",headers)
            expected=hmac.new(bytes.fromhex(secret),b"DFL-LIVE-HEALTH-V1\n"+data,hashlib.sha256).hexdigest()
            self.assertEqual(headers["x-dfl-health-signature"],"v1="+expected)
            published.append(json.loads(data))
            return 200,{"ok":True,"result":"applied","recheckWhatsApp":len(published)<3}
        def sleep(sec): clock[0]+=sec
        self.assertEqual(c.run(True,"fixture",secret,lambda _:self.healthy,transport,lambda:clock[0],sleep),0)
        self.assertEqual(len(probes),3)
        self.assertEqual(len(published),3)
        self.assertEqual({o["scope"] for o in published[0]["observations"]},
                         {"server","whatsapp","backups","workers"})
        self.assertEqual(published[-1]["observations"][0]["scope"],"whatsapp")
        self.assertEqual(published[-1]["issuedAt"]-published[0]["issuedAt"],90000)
        self.assertNotIn(secret,json.dumps(published))
    def test_stable_incident_no_extra_checks(self):
        calls=[]
        def transport(url,headers,data=None):
            calls.append(url)
            if url==c.SESSION:
                return 200,{"instance":{"instanceName":"dfl-clientes","state":"close"}}
            return 200,{"ok":True,"result":"applied","recheckWhatsApp":False}
        self.assertEqual(c.run(True,"fixture","ab"*32,lambda _:self.healthy,transport,
                               lambda:self.now,lambda _:self.fail("stable state must not sleep")),0)
        self.assertEqual(calls,[c.SESSION,c.RECEIPT])
    def test_invalid_receipt_does_not_certify(self):
        self.assertIsNone(c.publish([], "ab"*32, lambda *_:(200,{"ok":True,"result":"applied"}), lambda:self.now))
    def test_no_publish_by_default(self):
        self.assertEqual(c.run(False,"","",lambda _:None,lambda *_:self.fail("network"),lambda:self.now),0)
        self.assertEqual(c.run(True,"","invalid",lambda _:None,lambda *_:self.fail("network"),lambda:self.now),1)
if __name__=="__main__":
    unittest.main()
