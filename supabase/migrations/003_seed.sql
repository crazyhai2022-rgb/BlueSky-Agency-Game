-- 003: starter content. Inserts only; existing rows are never overwritten.
insert into public.site_settings(key, value) values
('branding', '{"site_name":"BlueSky Agency","description":"Free-to-play games for fun. No betting, no real money.","logo_url":"/brand/mark.png","favicon_url":"/brand/icon-192.png","login_logo_url":"/brand/logo.png","signup_logo_url":"/brand/logo.png","footer_text":"© BlueSky Agency · Free entertainment only"}'),
('appearance', '{"primary":"#2458ff","secondary":"#8b5cf6","background":"#070a14","surface":"#101728","text":"#eef2ff","font":"Poppins","font_size":15,"button_style":"gradient","radius":14,"mode":"dark","allow_mode_toggle":true}'),
('auth_pages', '{"signup_heading":"Create your free account","login_heading":"Login","welcome_text":"Welcome back!","login_bg":"","signup_bg":"","promo_image":"","promo_title":"Play. Compete. Have fun.","promo_text":"Spin, Dragon Tiger, Ludo, Teen Patti and more. 100% free, no real money.","label_user_id":"User ID","label_mobile":"Mobile number","label_password":"Password","label_confirm":"Confirm password","signup_button":"Create account","login_button":"Login","help_text":"User ID: 4-20 letters, numbers or _","footer_text":"Free entertainment only. No wagering, no cash prizes."}'),
('homepage', '{"banner_seconds":5,"promo_text":"All games are free. Points have no money value.","sections":[{"key":"banners","title":"Offers","visible":true},{"key":"trending","title":"Trending Games","visible":true},{"key":"recent","title":"Recently Added","visible":true},{"key":"popular","title":"Popular Games","visible":true},{"key":"live","title":"Live Games","visible":true},{"key":"announcements","title":"Announcements","visible":true},{"key":"support","title":"Need help?","visible":true}]}'),
('menu', '{"items":[
{"key":"home","label":"Home","label_hi":"होम","path":"/","visible":true},
{"key":"lobby","label":"Game Lobby","label_hi":"गेम लॉबी","path":"/lobby","visible":true},
{"key":"spin","label":"Spin","label_hi":"स्पिन","path":"/game/spin","visible":true},
{"key":"dragon_tiger","label":"Dragon Tiger","label_hi":"ड्रैगन टाइगर","path":"/game/dragon-tiger","visible":true},
{"key":"ludo","label":"Ludo","label_hi":"लूडो","path":"/game/ludo","visible":true},
{"key":"teen_patti","label":"Teen Patti","label_hi":"तीन पत्ती","path":"/game/teen-patti","visible":true},
{"key":"cards","label":"Card Games","label_hi":"कार्ड गेम्स","path":"/lobby?cat=card","visible":true},
{"key":"live","label":"Live Games","label_hi":"लाइव गेम्स","path":"/live","visible":true},
{"key":"history","label":"Game History","label_hi":"गेम हिस्ट्री","path":"/history","visible":true},
{"key":"profile","label":"My Profile","label_hi":"मेरी प्रोफ़ाइल","path":"/profile","visible":true},
{"key":"notifications","label":"Notifications","label_hi":"सूचनाएँ","path":"/notifications","visible":true},
{"key":"support","label":"Support","label_hi":"सहायता","path":"/support","visible":true},
{"key":"privacy","label":"Privacy Policy","label_hi":"गोपनीयता नीति","path":"/page/privacy","visible":true},
{"key":"terms","label":"Terms & Conditions","label_hi":"नियम व शर्तें","path":"/page/terms","visible":true}]}'),
('contact', '{"telegram_enabled":false,"telegram_url":"","whatsapp_enabled":false,"whatsapp_url":"","support_text":"Chat with support","position":"right","show_mobile":true,"show_desktop":true,"email":"","phone":"","contact_text":"Send us a message from the Support page."}'),
('app', '{"enabled":true,"name":"BlueSky Agency","icon_url":"/brand/icon-192.png","qr_image_url":"","android_url":"","download_page_url":"","description":"Install the web app on your phone for quick access.","popup_enabled":false,"popup_title":"Get our app","popup_message":"Add BlueSky Agency to your home screen.","popup_style":"bottom","download_label":"Get App","dismiss_label":"Not now","delay_seconds":30,"interval_hours":72,"max_shows":3}'),
('points', '{"enabled":true,"signup_bonus":100,"play_reward":1,"win_reward":5,"daily_game_cap":100,"notice":"Entertainment points are free, have no money value and cannot be bought, transferred, redeemed or exchanged."}'),
('auth', '{"signup_enabled":true,"otp_enabled":false,"otp_api_id":"","otp_ttl_seconds":300}')
on conflict do nothing;

insert into public.role_permissions
select 'admin', p from unnest(array['dashboard','users.view','users.manage','points.manage','games.manage','content.manage','support.manage','reports.view','logs.view']) p
union all select 'support', p from unnest(array['dashboard','users.view','support.manage']) p
on conflict do nothing;

insert into public.game_categories values ('live','Live Games',0),('card','Card Games',1),('board','Board Games',2),('casual','Casual & Skill',3) on conflict do nothing;

insert into public.games(slug,name,engine,category,description,instructions,rules,config,sort,trending,popular) values
('spin','Lucky Spin','spin','live','A colourful live wheel. Everyone sees the same result.',E'1. Wait for a new round.\n2. Pick a number as a free guess (optional).\n3. Picks lock a few seconds before the round ends.\n4. The wheel shows the published result.','The result comes from a random server seed whose SHA-256 hash is shown before the result. After the round the seed is revealed so anyone can verify it. Guessing is free. Nothing is staked or lost.','{"round_seconds":30,"lock_seconds":5,"segments":["0","1","2","3","4","5","6","7","8","9"],"sound":true,"animation":true}',0,true,true),
('dragon-tiger','Dragon Tiger','dragon_tiger','live','One card each for Dragon and Tiger. Higher card wins.',E'1. Make a free guess: Dragon, Tiger or Tie.\n2. Picks lock before the round ends.\n3. Both cards are revealed together for every player.','Ace is low, King is high. Suits do not matter. Cards are drawn independently. No betting.','{"round_seconds":30,"lock_seconds":5,"sound":true,"animation":true}',1,true,true),
('ludo','Ludo','ludo','board','Classic Ludo against the computer or friends on one phone.','Roll the dice and tap a highlighted token. A 6 brings a token out and gives another roll.','Reach home with all four tokens first. Landing on an opponent outside a safe square sends it back.','{"sound":true,"animation":true}',2,true,false),
('teen-patti','Teen Patti (Social)','teen_patti','card','Three-card hands against computer players. No chips, no pot.','Deal a hand, optionally swap one card once, then show.','Ranking: Trail > Pure Sequence > Sequence > Colour > Pair > High Card. Non-wagering social game.','{"bots":2,"sound":true,"animation":true}',3,false,true),
('tic-tac-toe','Tic Tac Toe','tictactoe','casual','Beat the computer in three-in-a-row.','Tap an empty square. Make three in a line.','You play X and move first.','{"sound":true,"animation":true,"difficulty":"medium"}',4,false,false),
('memory-match','Memory Match','memory','casual','Find all matching pairs.','Flip two cards at a time and remember their places.','Finish with as few moves as possible.','{"sound":true,"animation":true,"pairs":8}',5,false,false)
on conflict (slug) do nothing;

-- 60 Spin demo scenarios
insert into public.demo_patterns(game_id,label,data)
select g.id, 'DEMO Spin ' || lpad((n+1)::text,2,'0') || ' - ' || (array['Rising run','Falling run','Repeat number','Odd only','Even only','High / low'])[n%6+1],
  jsonb_build_object('sequence', (select jsonb_agg((case n%6
      when 0 then (n/6+i)%10 when 1 then (19-n/6-i)%10 when 2 then case when i<3 then (n/6)%10 else (n/6+i*3)%10 end
      when 3 then 2*((n/6+i*(1+n/30))%5)+1 when 4 then 2*((n/6+i*(2+n/30))%5)
      else case when i%2=1 then (n/6+i*(1+n/30))%5 else 9-(n/6+i*(1+n/30))%5 end end)::text order by i) from generate_series(0,7) i))
from public.games g, generate_series(0,59) n where g.slug = 'spin' on conflict do nothing;

-- 60 Dragon Tiger demo scenarios (card = rank 0..12 + 13 * suit)
insert into public.demo_patterns(game_id,label,data)
select g.id, 'DEMO Dragon Tiger ' || lpad((n+1)::text,2,'0') || ' - ' || (array['Dragon streak','Tiger streak','Alternating','Tie lesson','Close cards','Mixed'])[n%6+1],
  jsonb_build_object('rounds', (select jsonb_agg(jsonb_build_object('dragon', c.d + 13*((n/6+i)%4), 'tiger', c.t + 13*((n/6+i+1)%4)) order by i)
    from generate_series(0,4) i, lateral (select (n/6+i)%6 as lo) a, lateral (select
      case n%6 when 0 then a.lo+6 when 1 then a.lo when 2 then case when i%2=0 then a.lo+6 else a.lo end
        when 3 then case when i%2=0 then (n/6+i*2)%13 else a.lo+6 end when 4 then case when i%2=0 then a.lo+1 else a.lo end else (n/6*5+i*7)%13 end as d,
      case n%6 when 0 then a.lo when 1 then a.lo+6 when 2 then case when i%2=0 then a.lo else a.lo+6 end
        when 3 then case when i%2=0 then (n/6+i*2)%13 else a.lo end when 4 then case when i%2=0 then a.lo else a.lo+1 end else (n/6*3+i*4+1)%13 end as t) c))
from public.games g, generate_series(0,59) n where g.slug = 'dragon-tiger' on conflict do nothing;

insert into public.demo_patterns(game_id,label,data)
select g.id, 'DEMO Teen Patti ' || lpad(v.n::text,2,'0') || ' - ' || v.l, jsonb_build_object('cards', v.c::jsonb)
from public.games g, (values (1,'Trail of Aces','[0,13,26]'),(2,'Trail of Sevens','[6,19,32]'),(3,'Pure sequence A-K-Q','[0,12,11]'),(4,'Pure sequence 4-5-6','[16,17,18]'),
 (5,'Sequence A-2-3','[0,14,28]'),(6,'Sequence 9-10-J','[8,22,36]'),(7,'Colour','[1,5,9]'),(8,'Colour with King','[25,15,19]'),(9,'Pair of Kings','[12,25,3]'),
 (10,'Pair of Twos','[1,14,50]'),(11,'High card Ace','[0,18,35]'),(12,'High card Queen','[11,17,28]')) v(n,l,c)
where g.slug = 'teen-patti' on conflict do nothing;

insert into public.demo_patterns(game_id,label,data)
select g.id, 'DEMO Ludo ' || lpad((n+1)::text,2,'0') || ' - dice tutorial',
  jsonb_build_object('dice', (select jsonb_agg(case when i=0 then 6 else abs(hashtext(n || ':' || i)::bigint)%6+1 end order by i) from generate_series(0,9) i))
from public.games g, generate_series(0,11) n where g.slug = 'ludo' on conflict do nothing;

with p(slug,title,body) as (values
('privacy','Privacy Policy',E'## What we collect\nUser ID, country code, mobile number, optional profile photo, game and activity history, and login records (including IP address and browser).\n\n## Why\nTo run your account, keep it secure and provide the games.\n\n## Storage and sharing\nData is stored with our database provider (Supabase). [ADD any other service providers, for example an SMS provider.] We do not sell personal data.\n\n## Retention and deletion\n[ADD retention period.] To request deletion, contact [ADD support email].\n\n## Operator\n[ADD legal business name and address.]'),
('terms','Terms & Conditions',E'## Free entertainment\nAll games are free. There is no betting, staking, cash prize or payout.\n\n## Points\nEntertainment points have no money value and cannot be bought, transferred, redeemed or exchanged.\n\n## Accounts\nOne person per account. Keep your password private. We may suspend accounts that cheat or abuse the service.\n\n## Eligibility\n[ADD minimum age and allowed regions.]\n\n## Operator and law\n[ADD legal business name, address and governing law.]'),
('about','About Us',E'BlueSky Agency offers free-to-play games for fun.\n\n[ADD details about your business.]'),
('contact','Contact Us',E'Use the Support page to send us a message.\n\n[ADD support email, phone and address.]'),
('disclaimer','Disclaimer',E'This website is for entertainment only. Live rounds are computer-generated and are not linked to any real-world event. Nothing here offers money or money''s worth.\n\n[ADD any other disclaimers.]'),
('free-play','Responsible Play & Free Play Guidelines',E'- Every game here is free.\n- Take regular breaks.\n- Points are only a score.\n- Never pay anyone who offers to sell points or promises winnings; it is a scam. Report it to support.'),
('refund','Refund Policy',E'This website currently sells nothing, so there are no refunds.\n\n[UPDATE this page before selling any cosmetic or digital item.]')
), q as (select slug, title, E'> STARTER DRAFT - not legal advice. Replace every [ADD ...] item and get a legal review before launch.\n\n' || body as body from p),
a as (insert into public.legal_pages(slug,title,content,published) select slug,title,body,true from q on conflict do nothing returning slug, title, content)
insert into public.legal_drafts(slug,title,content) select slug,title,content from a on conflict do nothing;
