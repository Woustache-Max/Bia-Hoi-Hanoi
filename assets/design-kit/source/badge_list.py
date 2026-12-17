import badges
from badge_glyphs import G
badges.GLYPHS.update(G)
badges.CATS.update({
    'checkins': ('#c9602a', 'Check-ins'),
    'people': ('#6a3f8f', 'People'),
    'lists': ('#7b4b2a', 'Lists & saves'),
    'times': ('#2e2f5c', 'Time & vibe'),
    'legend': ('#1d1a16', 'Legend'),
})
SECTIONS = [
    ('spots', 'Spots', [
        ('first_spot', 'First Pour', 'Added your first bia hơi spot', 'glass', 'bronze'),
        ('scout', 'Scout', 'Added 10 spots to the map', 'binoculars', 'silver'),
        ('cartographer', 'Cartographer', 'Added 25 spots to the map', 'map', 'gold'),
        ('completionist', 'Completionist', 'Added 5 spots with every detail filled in (+ a photo)', 'checklist', 'silver'),
        ('trendsetter', 'Trendsetter', 'A spot you added drew 10 different reviewers', 'sprout', 'gold'),
        ('verified_spot', 'Legit', 'Had one of your spots verified by someone else', 'seal', 'bronze'),
        ('trusted', 'Trusted Local', 'Had 10 of your spots verified by others', 'nonla', 'gold'),
    ]),
    ('reviews', 'Reviews', [
        ('first_review', 'First Words', 'Wrote your first review', 'pencil', 'bronze'),
        ('regular', 'Opinionated', 'Wrote 10 reviews', 'cards', 'bronze'),
        ('critic', 'Bia Hơi Critic', 'Wrote 30 reviews', 'critic', 'silver'),
        ('century_club', 'Century Club', 'Wrote 100 reviews', 'century', 'gold'),
        ('pioneer', 'Pioneer', 'First to review 5 new spots', 'flag', 'silver'),
        ('wordsmith', 'Wordsmith', 'Wrote 1,500+ words across your reviews', 'nib', 'silver'),
        ('all_rounder', 'All-Rounder', 'Rated all 5 categories in 20 reviews', 'radar', 'gold'),
        ('beer_sommelier', 'Beer Sommelier', 'Rated beer quality at 10 different spots', 'sommelier', 'silver'),
        ('foodie', 'Foodie', 'Rated Food & snacks at 10 different spots', 'noodles', 'silver'),
    ]),
    ('checkins', 'Check-ins', [
        ('the_usual', 'The Usual', 'Checked in at the same spot 5 times', 'loop', 'bronze'),
        ('hoi_hopper', 'Hơi Hopper', 'Checked in at 10 different spots', 'grasshopper', 'silver'),
        ('bia_crawl', 'Bia Crawl', 'Checked in at 3 different spots in one night', 'crawl', 'silver'),
    ]),
    ('photos', 'Photos', [
        ('photographer', 'Photographer', 'Uploaded your first photo', 'camera', 'bronze'),
        ('gallery_owner', 'Gallery Owner', 'Uploaded 25 photos total', 'frames', 'silver'),
        ('snapshot_star', 'Snapshot Star', 'A photo you uploaded got 15 likes', 'polaroid', 'gold'),
    ]),
    ('areas', 'Areas', [
        ('district_explorer', 'City-Wide', 'Reviewed spots in 6 of Hanoi’s 12 urban areas', 'skyline', 'silver'),
        ('all_districts', 'Deep in the Districts', 'Reviewed a spot in all 12 Hanoi urban areas', 'compass', 'gold'),
        ('old_quarter', 'Old Quarter Crawler', 'Reviewed 15 spots in Hoàn Kiếm', 'tubehouses', 'gold'),
        ('tay_ho', 'Tây Hồ Regular', 'Reviewed 10 spots in Tây Hồ', 'pagoda', 'silver'),
    ]),
    ('times', 'Time & vibe', [
        ('early_bird', 'Early Bird', 'Reviewed 3 places between 9am and noon', 'alarm', 'bronze'),
        ('golden_hour', 'Golden Hours', 'Reviewed 3 places between 5 and 7pm', 'sunset', 'bronze'),
        ('night_owl', 'Night Owl', 'Reviewed 3 places between 10pm and 3am', 'owl', 'silver'),
        ('plastic_stool', 'Plastic Stool Regular', 'Reviewed 12 street-side spots', 'stool', 'silver'),
    ]),
    ('people', 'People', [
        ('helpful', 'Uncle Approved', 'Got 20 helpful votes on your reviews', 'thumbs', 'silver'),
        ('community_pillar', 'Full Uncle', 'Got 50 helpful votes on your reviews', 'thumbs_wreath', 'gold'),
        ('keeper_candle', 'Keeper of the Candle', 'Reported a spot as closed, and an admin confirmed it', 'candle', 'silver'),
        ('first_invite', 'Bring a Friend', 'Invited 1 friend who joined Bác Hơi', 'handshake', 'bronze'),
        ('crew', 'The Crew', 'Invited 3 friends who joined Bác Hơi', 'crew', 'silver'),
        ('hype_uncle', 'Hype Uncle', 'Invited 5 friends who joined Bác Hơi', 'megaphone', 'gold'),
        ('family', 'Part of the Family', 'Finished the new-member checklist', 'home', 'bronze'),
    ]),
    ('lists', 'Lists & saves', [
        ('curator', 'Curator', 'Made a list with 5 or more spots', 'list', 'bronze'),
        ('hoarder', 'Hoarder', 'Saved 10 spots', 'bookmarks', 'bronze'),
    ]),
    ('legend', 'Legend', [
        ('legend', 'Bác Hơi Legend', 'Earned 25 other badges', 'trophy', 'gold'),
        ('hall_of_fame', 'Hall of Fame', 'Every badge except Keeper of the Candle', 'fame', 'gold'),
    ]),
]
