-- Suspend only the automatic new-booking dispatch to WhatsEli.
alter table club.public_booking_requests disable trigger eli_queue_booking_notice;
select cron.alter_job(jobid, active => false) from cron.job where jobname = 'eli-club-booking-notices';
