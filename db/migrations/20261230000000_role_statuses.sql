-- migrate:up

alter table applications rename to role_statuses;
alter table role_statuses rename constraint applications_pkey to role_statuses_pkey;
alter table role_statuses rename constraint applications_status_or_note to role_statuses_status_or_note;
alter table role_statuses rename constraint applications_user_id_fkey to role_statuses_user_id_fkey;

-- migrate:down

alter table role_statuses rename constraint role_statuses_user_id_fkey to applications_user_id_fkey;
alter table role_statuses rename constraint role_statuses_status_or_note to applications_status_or_note;
alter table role_statuses rename constraint role_statuses_pkey to applications_pkey;
alter table role_statuses rename to applications;
