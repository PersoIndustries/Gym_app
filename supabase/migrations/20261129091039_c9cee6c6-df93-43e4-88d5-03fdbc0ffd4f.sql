create or replace function public.validate_profile_bio() returns trigger language plpgsql set search_path to 'public' as $$ begin
 if length(new.bio)>500 then raise exception 'La descripción admite hasta 500 caracteres'; end if;
 if new.avatar_url is not null and not (new.avatar_url ~ '^https://\S+$' and length(new.avatar_url)<=2000 or new.avatar_url ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+$' and length(new.avatar_url)<=40000) then raise exception 'Foto de perfil no válida'; end if;
 return new; end $$;