-- منح بوابة الخادم صلاحيات الجداول (service_role يتجاوز RLS لكنه يحتاج GRANT)
grant select, insert, update, delete on public.ajf_churches to service_role;
grant select, insert, update, delete on public.ajf_accounts to service_role;
grant select, insert, update, delete on public.ajf_sessions to service_role;
grant select, insert, update, delete on public.ajf_church_data to service_role;
grant select, insert, update, delete on public.ajf_setup_tokens to service_role;
grant select, insert, update, delete on public.ajf_app_version to service_role;
