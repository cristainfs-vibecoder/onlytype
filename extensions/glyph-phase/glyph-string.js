// CFontFile.GetString2C from the pinned ONLYOFFICE SDK, AGPL-3.0-only.
// Kept verbatim in sdkjs.patch; prepare.py verifies the correspondence.
		this.GetString2C = function(pString)
		{
			// First we calculate everything based only on the font FontMatrix
			if (this.m_bIsTransform)
				this.UpdateMatrix();

			var pCurGlyph = pString.m_pGlyphsBuffer[0];
			var ushUnicode = pCurGlyph.lUnicode;

			var _cache_array = (this.m_bStringGID === false) ? this.m_arrCacheSizes : this.m_arrCacheSizesGid;

            var usePhase = AscFonts.GlyphPhaseExperiment.enabled && AscFonts.FT_Phase_Translate && this.m_bStringGID && (this.m_pFaceInfo.family_name === "Minion 3" || this.m_pFaceInfo.family_name === "Equity OT A");
			var charSymbolObj = _cache_array[ushUnicode];
			if (undefined == charSymbolObj || (null == charSymbolObj.oBitmap && charSymbolObj.bBitmap === false && !usePhase))
			{
				_cache_array[ushUnicode] = this.CacheGlyph(ushUnicode, !usePhase);
				charSymbolObj = _cache_array[ushUnicode];
			}

			if (!charSymbolObj)
				return;

            // Non-normal glyphs keep the native raster path, including the
            // default glyph. A measure-only entry must not hide its bitmap.
            if (usePhase && charSymbolObj.eState !== EGlyphState.glyphstateNormal) {
                usePhase = false;
                if (!charSymbolObj.oBitmap && charSymbolObj.bBitmap === false) {
                    _cache_array[ushUnicode] = this.CacheGlyph(ushUnicode, true);
                    charSymbolObj = _cache_array[ushUnicode];
                }
            }
			var eState = charSymbolObj.eState;
			pCurGlyph.eState = charSymbolObj.eState;
			if (EGlyphState.glyphstateMiss == eState)
			{
				pCurGlyph.fX = 0;
				pCurGlyph.fY = 0;

				pCurGlyph.fLeft = 0;
				pCurGlyph.fTop = 0;
				pCurGlyph.fRight = 0;
				pCurGlyph.fBottom = 0;
				return;
			}

			// no kerning for now.
			var fX = pString.m_fX;
			var fY = pString.m_fY;
			var _m = pString.m_arrCTM;

			// Calculate the starting point based on the global matrix
			pCurGlyph.fX = (_m[4] + fX * _m[0] + fY * _m[2] - pString.m_fX);
			pCurGlyph.fY = (_m[5] + fX * _m[1] + fY * _m[3] - pString.m_fY);

			//pString.SetMetrics(nIndex, charSymbolObj.oMetrics.fWidth, charSymbolObj.oMetrics.fHeight, charSymbolObj.oMetrics.fHoriAdvance, charSymbolObj.oMetrics.fHoriBearingX, charSymbolObj.oMetrics.fHoriBearingY, charSymbolObj.oMetrics.fVertAdvance, charSymbolObj.oMetrics.fVertBearingX, charSymbolObj.oMetrics.fVertBearingY);
			pCurGlyph.oMetrics = charSymbolObj.oMetrics;

			/*
			pCurGlyph.fLeft   = charSymbolObj.oBBox.fMinX;
			pCurGlyph.fTop    = charSymbolObj.oBBox.fMaxY;
			pCurGlyph.fRight  = charSymbolObj.oBBox.fMaxX;
			pCurGlyph.fBottom = charSymbolObj.oBBox.fMinY;
			*/

			pCurGlyph.bBitmap = charSymbolObj.bBitmap;
			pCurGlyph.oBitmap = charSymbolObj.oBitmap;
            if (usePhase && eState === EGlyphState.glyphstateNormal) {
                var qx = Math.round((pString.m_fX + pCurGlyph.fX) * 4);
                var qy = Math.round((pString.m_fY + pCurGlyph.fY) * 4);
                var ox = Math.floor(qx / 4), oy = Math.floor(qy / 4);
                var px = qx - ox * 4, py = qy - oy * 4;
                var bitmap = phaseBitmap(this, charSymbolObj, ushUnicode, px, py);
                if (bitmap) {
                    bitmap.phaseCorrect = true;
                    pCurGlyph.oBitmap = bitmap;
                    pCurGlyph.bBitmap = true;
                } else if (!charSymbolObj.oBitmap) {
                    var fallbackRaster = this.CacheGlyph(ushUnicode, true);
                    pCurGlyph.oBitmap = fallbackRaster.oBitmap; pCurGlyph.bBitmap = fallbackRaster.bBitmap;
                }
            }

			pString.m_fEndX = charSymbolObj.fAdvanceX + this.m_fCharSpacing + pString.m_fX;
			pString.m_fEndY = pString.m_fY;
		};
