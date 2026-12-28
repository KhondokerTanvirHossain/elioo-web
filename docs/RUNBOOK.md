# eliooo.org runbook

The site runs as container `elioo-web-<sha>-<time>` on the GCP VM `eliooo-sg-01` (35.187.237.116, asia-southeast1-b), on Docker network `web_edge` under the alias `elioo-web`. The VM has no open web ports: the `cloudflared-web` container carries traffic in through a Cloudflare Tunnel. Cloudflare terminates TLS; the Caddy inside the image (`deploy/Caddyfile`) sends http to https and www to the apex, and sets the security headers.

The VM also runs Clinioo (`/opt/clinioo`, `clinioo-*` containers, `clinioo_*` networks, its own tunnel) and `tanvir-web`. Never touch those from here, and never run a global `docker prune`.

Connect:

    gcloud compute ssh eliooo-sg-01 --project=project-de2c5a21-3bae-4891-b9d --zone=asia-southeast1-b

## Deploy

Automatic: a push to `main` that passes CI builds `ghcr.io/khondokertanvirhossain/elioo-web:<sha>`, copies `deploy/deploy.sh` to `/opt/web-sites/elioo-web/` and runs it, then smoke-tests `vars.SMOKE_BASE_URL`. The script stops before pulling if `/` has less than 2 GB free, because Clinioo's deploys need that.

By hand on the VM:

    IMAGE_TAG=<sha> bash /opt/web-sites/elioo-web/deploy.sh

Repository secrets: `GCP_VM_HOST`, `GCP_VM_USER`, `GCP_VM_SSH_KEY` and `GCP_VM_FINGERPRINT`. The VM's IP is not reserved: if it changes, update `GCP_VM_HOST`. The fingerprint must be the **ECDSA** host key's, because that is the one the appleboy actions check. If the VM is rebuilt, read it again on the VM:

    ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub | cut -d' ' -f2

## Rollback

    IMAGE_TAG=$(cat /opt/web-sites/elioo-web/PREV_TAG) bash /opt/web-sites/elioo-web/deploy.sh

`TAG` in the same folder is what is running; `PREV_TAG` is the one before it. The last three images are kept on the VM.

## Logs and status

    docker ps --filter name=elioo-web
    docker logs $(docker ps -q --filter name=elioo-web)
    docker logs --tail 20 cloudflared-web    # the tunnel's routes and errors

## Cloudflare

The tunnel `eliooo-web-sites` has two published application routes for this site, `eliooo.org` and `www.eliooo.org`, both to `http://elioo-web:8080`. Adding a route creates its DNS record. The tunnel also serves tanvir.eliooo.org, so do not delete it. The one named `eliooo-sg-01` is Clinioo's.

## Fall back to the EC2 box

The previous host (13.205.14.249, ap-south-1) keeps the last version deployed there, behind its shared Caddy (`n8n-caddy-1`, config `~/n8n/Caddyfile`). New deploys do not reach it. While its container still runs, in Cloudflare DNS:

1. Delete the `eliooo.org` and `www` tunnel records.
2. Add an A record `eliooo.org` to 13.205.14.249 and a CNAME `www` to `eliooo.org`, both DNS only.

That Caddy cannot renew the eliooo.org certificate while DNS points at Cloudflare. Once the certificate expires, a fallback shows a TLS error until Caddy gets a new one after the switch.

The box also serves medioo, bolo, drugdb and n8n. Never restart, recreate or `docker compose up` its Caddy container: every site there goes down. To change its Caddyfile:

    cp ~/n8n/Caddyfile ~/n8n/Caddyfile.bak-$(date -u +%Y%m%dT%H%M%SZ)
    # The file is bind-mounted: never replace it (no in-place sed, no editor that saves a new file).
    # Append with >>, or edit a copy and write it back over the same file:
    #   sed 's/old/new/' ~/n8n/Caddyfile > /tmp/Caddyfile.new && cat /tmp/Caddyfile.new > ~/n8n/Caddyfile
    docker exec n8n-caddy-1 cat /etc/caddy/Caddyfile | diff - ~/n8n/Caddyfile   # must print nothing
    docker exec n8n-caddy-1 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
    docker exec n8n-caddy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
    for h in medioo bolo drugdb; do curl -s -o /dev/null -w "$h %{http_code}\n" https://$h.eliooo.org/; done

This site's blocks there are in `deploy/edge-production.caddy` (eliooo.org, the www redirect, and the old staging address redirecting to eliooo.org). `deploy/edge-staging.caddy` is kept for reference only.

## Videos

Drop Remotion exports in `public/video/` (see its README for names and budgets) and push. `npm run check` fails if one is over budget.
