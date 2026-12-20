cloudpack_v4.bin.gz: the clouds' baked pack (BMCL v4, flags 31), from tools/colab/bake_clouds_v4.ipynb (v4.2) on Google Colab.
To replace it: look at the bake's preview_cloud_v4.png first, check the header (magic BMCL, version 4), then drop the
new file here under the same name and run the build (node tools/build.mjs). The game loads it automatically.
Use ?cl_pack=0 or ?cl_lut=0 in the URL to compare against the procedural clouds on the phone.
