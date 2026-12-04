-- El coach invita atletas solo con el mail (sin nombre ni nivel). Mientras no entra, se muestra la parte del mail
-- antes de la @; cuando entra, la ficha toma el nombre que puso en su cuenta (igual que en clubes, ver 0063).

create or replace function public.claim_athlete_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.athletes
  set auth_user_id = auth.uid(),
      full_name = case
        when full_name is null or full_name = split_part(email, '@', 1) then coalesce(public.my_account_name(), full_name)
        else full_name
      end
  where auth_user_id is null
    and email is not null
    and lower(email) = lower((select email from auth.users where id = auth.uid()));
  perform public.claim_institution_member();
end;
$$;

-- Los que ya entraron con el nombre provisorio toman el de su cuenta.
update public.athletes a
   set full_name = nullif(trim(u.raw_user_meta_data->>'full_name'), '')
  from auth.users u
 where u.id = a.auth_user_id and a.institution_id is null
   and nullif(trim(u.raw_user_meta_data->>'full_name'), '') is not null
   and a.full_name = split_part(a.email, '@', 1);
