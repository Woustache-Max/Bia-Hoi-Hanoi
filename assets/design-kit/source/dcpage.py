from iconset import GOLD_D
def page2(title, body, w, h, css='', script='class Component extends DCLogic {\n  renderVals() {\n    return {};\n  }\n}'):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:{GOLD_D}}}a:hover{{color:#8a5a0b}}
{css}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
{script}
</script>
</body>
</html>
'''
def ico(svg, cls='ico', extra=''):
    tag_end = svg.index('>')
    tag = svg[:tag_end]
    if 'style="' in tag:
        tag = tag.replace('style="', f'style="{extra}', 1)
    else:
        tag += f' style="{extra}"'
    return tag.replace('<svg ', f'<svg class="{cls}" ', 1) + svg[tag_end:]
