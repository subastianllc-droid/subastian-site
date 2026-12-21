alter table mail.settings add column if not exists alert_to text;
comment on column mail.settings.alert_to is 'Where Daniel''s internal signup/partner/sale alerts go. Customer replies still use reply_to.';
update mail.settings set alert_to = 'subastianllc@gmail.com';
