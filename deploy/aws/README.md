# Seedrix Learning on AWS

```
Visitor → Cloudflare (seedrixlearning.ae: DNS, TLS, cache)
        → EC2 seedrix-web, ap-south-1 (Mumbai), Elastic IP 65.1.0.25
          └─ /opt/seedrix          nginx (seedrix.co repo) owns ports 80/443
               └─ "edge" network → /opt/seedrix-learning  learning:3000 (this app)
GitHub push to main → Actions builds the image → ECR seedrix-learning → SSM runs deploy.sh
```

The server is shared with seedrix.co. Its nginx config (repo `seedrix-co/Seedrix-Website-`,
`deploy/aws/nginx.conf`) has the `seedrixlearning.ae` server blocks that proxy to this app.

| Piece | Where |
| --- | --- |
| Image | ECR `seedrix-learning` (ap-south-1) |
| CI role | IAM role `seedrix-github-deploy`, also trusted for `repo:SANJI400H/seedrix-training` (main + `production` environment); its ARN is the repo variable `AWS_DEPLOY_ROLE_ARN` |
| Public build values | GitHub repo variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, optional `NEXT_PUBLIC_SITE_URL` (default `https://seedrixlearning.ae`), `NEXT_PUBLIC_EMAIL`, `NEXT_PUBLIC_INSTAGRAM`, `NEXT_PUBLIC_LINKEDIN` |
| Server secrets | SSM Parameter Store `/seedrix/prod/LEARNING_<NAME>` (SecureString): `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM`, `SEEDRIX_TEAM_EMAIL`, `INVOICE_ADMIN_SECRET`, `PAYMENT_PROVIDER`, `NGENIUS_*`, `PAYMENT_CARD_ENABLED`, `PAYMENT_TABBY_ENABLED`, `PAYMENT_TAMARA_ENABLED`, `LEAD_INGEST_SECRET`, `META_*` |
| Cloudflare | Zone `seedrixlearning.ae`: proxied A records for `@` and `www` → 65.1.0.25, SSL/TLS mode **Full** |

## Everyday use

- **Deploy:** push or merge to `main`, or Actions → *Deploy to AWS* → *Run workflow*.
- **Set a secret:** `.\deploy\aws\set-secret.ps1 RESEND_API_KEY` (prompts for the value), then re-run the workflow.
- **Shell on the server:** `aws ssm start-session --target i-050cb45ca88c1b49f --region ap-south-1 --profile seedrix`
- **Logs:** in a session, `cd /opt/seedrix-learning && sudo docker compose logs -f`
- **Database:** Supabase; apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`).
