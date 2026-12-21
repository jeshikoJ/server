# Deploy: Terraform + GitHub Actions + monitoring + SSL

Run these on your PC, from the repo folder. Do them in order.

## 1. Tools (once)
    winget install Hashicorp.Terraform
    winget install Amazon.AWSCLI
Open a new cmd window, then run `aws configure` (region `ap-southeast-2`).

## 2. Push the files
    git add .
    git commit -m "Add Terraform, CI/CD, monitoring, SSL"
    git push

## 3. Create the server
Pick a free subdomain at duckdns.org, then:

    cd infra
    terraform init
    terraform apply -var="domain=YOURNAME.duckdns.org"

If it says the OIDC provider already exists, add `-var="create_oidc_provider=false"`.

## 4. Point DNS
In DuckDNS, set the subdomain IP to the `public_ip` output.

## 5. Turn on auto-deploy
GitHub repo > Settings > Secrets and variables > Actions > Variables:
- `AWS_ROLE_ARN` = `deploy_role_arn` output
- `INSTANCE_ID` = `instance_id` output

Wait about 5 minutes for the first boot. After that, every push to main deploys.

## 6. Monitoring
Open `https://YOURNAME.duckdns.org/grafana/`, user `admin`.
Get the password: EC2 console > instance > Connect > Session Manager, then
`sudo cat /opt/veloce.env`. Open Dashboards > Veloce overview.

## Troubleshooting (on the server)
    sudo tail -50 /var/log/cloud-init-output.log
    sudo docker ps
    sudo docker logs veloce-caddy-1

## Remove everything (stops the charges)
    cd infra
    terraform destroy -var="domain=YOURNAME.duckdns.org"

Keep `infra/terraform.tfstate` safe on your PC. Terraform needs it to change or destroy the server.
