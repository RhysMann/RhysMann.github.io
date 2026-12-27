"""The fifteen places, in the order they are flown. centre lat, lon; best months for a clear picture; start and finish (lat, lon) of the run."""
P = {
 'table':    dict(name='Table Mountain', land='South Africa', at=(-33.975, 18.400), months=(1, 2, 3), tree=600, nd=.55, nosnow=1, start=(-33.9625, 18.4035)),
 'wadirum':  dict(name='Wadi Rum', land='Jordan', at=(29.585, 35.420), months=(4, 5, 10), nosnow=1, tree=-1, strata=(38, .5), dry=1, sat=1.55, lift=1.12),
 'trolltunga': dict(name='Trolltunga', land='Norway', at=(60.115, 6.700), months=(7, 8), tree=900, nd=.62, start=(60.124, 6.74), viam=[(2600, 300), (1400, -1000), (200, -1500), (-1500, -1000), (-3600, -1200), (-5300, -500)]),
 'grandcanyon': dict(name='Grand Canyon', land='USA', at=(36.095, -112.110), months=(5, 6, 9), nosnow=1, tree=-1, strata=(64, .75), dry=1, sat=1.55, lift=1.12),
 'dolomites': dict(name='Tre Cime', land='Italy', at=(46.610, 12.290), months=(7, 8, 9), tree=2000, strata=(40, .4), start=(46.6187, 12.3028)),
 'zion':     dict(name='Zion', land='USA', at=(37.250, -112.950), months=(5, 6, 9), nosnow=1, tree=2400, nd=.55, strata=(60, .5), dry=1, start=(37.2692, -112.9477), sat=1.55, lift=1.12),
 'milford':  dict(name='Milford Sound', land='New Zealand', at=(-44.645, 167.905), months=(1, 2, 3), tree=900, nd=.62, start=(-44.6297, 167.8553)),
 'yosemite': dict(name='Yosemite', land='USA', at=(37.735, -119.590), months=(6, 7), tree=2700, nd=.55, strata=(80, .1), start=(37.746, -119.5332), via=[(37.7525, -119.5450), (37.7440, -119.5720), (37.7400, -119.5950), (37.7290, -119.6250), (37.7190, -119.6480), (37.7180, -119.6620)]),
 'chamonix': dict(name='Mont Blanc', land='France', at=(45.880, 6.880), months=(7, 8), tree=2050, start=(45.8787, 6.8873)),
 'tianmen':  dict(name='Tianmen', land='China', at=(29.053, 110.480), months=(5, 8, 9, 10), nosnow=1, tree=1500, nd=.60, strata=(70, .3), start=(29.053, 110.479)),
 'paine':    dict(name='Torres del Paine', land='Chile', at=(-50.955, -72.985), months=(1, 2, 3), tree=800, nd=.58, start=(-50.944, -72.99), viam=[(400, 300), (1700, -1000), (3300, -1900), (4300, 200), (5300, 2300), (3900, 4900)]),
 'matterhorn': dict(name='Matterhorn', land='Switzerland', at=(45.985, 7.690), months=(7, 8, 9), tree=2150, start=(45.9766, 7.6586)),
 'angel':    dict(name='Angel Falls', land='Venezuela', at=(5.968, -62.535), months=(1, 2, 3), nosnow=1, tree=2500, nd=.62, strata=(70, .5), start=(5.9675, -62.5356)),
 'trango':   dict(name='Trango Towers', land='Pakistan', at=(35.745, 76.190), months=(7, 8, 9), tree=-1, strata=(90, .1), start=(35.756, 76.195)),
 'everest':  dict(name='Everest', land='Nepal', at=(27.975, 86.900), months=(10, 11, 12), tree=-1, strata=(70, .3), start=(27.9881, 86.925)),
}
