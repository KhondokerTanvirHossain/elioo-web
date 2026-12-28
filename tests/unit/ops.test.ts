import { readFileSync } from 'node:fs';

const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
const runbook = readFileSync('docs/RUNBOOK.md', 'utf8');

test('a failed smoke test rolls back to the previous tag', () => {
  expect(workflow).toMatch(/if: failure\(\) && steps\.smoke\.outcome == 'failure'/);
  expect(workflow).toContain('IMAGE_TAG=$(cat /opt/web-sites/elioo-web/PREV_TAG) bash /opt/web-sites/elioo-web/deploy.sh');
  expect(workflow).toMatch(/id: smoke/);
});
test('every SSH step targets the GCP VM and pins its host key', () => {
  const steps = workflow.match(/uses: appleboy\//g) ?? [];
  expect(steps.length).toBe(3);
  for (const s of ['host: ${{ secrets.GCP_VM_HOST }}', 'username: ${{ secrets.GCP_VM_USER }}', 'key: ${{ secrets.GCP_VM_SSH_KEY }}', 'fingerprint: ${{ secrets.GCP_VM_FINGERPRINT }}']) {
    expect(workflow.split(s).length - 1).toBe(steps.length);
  }
  expect(workflow).not.toMatch(/EC2|ec2-user/);
});
test('the runbook never replaces the bind-mounted Caddyfile and checks the container sees the edit', () => {
  expect(runbook).not.toMatch(/sed -i/);
  expect(runbook).toContain('docker exec n8n-caddy-1 cat /etc/caddy/Caddyfile | diff - ~/n8n/Caddyfile');
});

test('the smoke test never pipes curl into grep -q (SIGPIPE fails it under pipefail)', () => {
  const smoke = readFileSync('scripts/smoke.sh', 'utf8');
  expect(smoke).not.toMatch(/curl[^\n]*\|\s*grep -q/);
  expect(smoke).toMatch(/--max-time/);
});

test('the smoke test checks markup, not marketing copy that changes', () => {
  const smoke = readFileSync('scripts/smoke.sh', 'utf8');
  expect(smoke).not.toContain('Four products.');
  expect(smoke).toContain('id="products"');
});
