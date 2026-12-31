/* js-aruco2 2.0.0, MIT licence, see README of that project */
(function(){/*
Copyright (c) 2011 Juan Mellado

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/

/*
References:
- "OpenCV: Open Computer Vision Library"
  http://sourceforge.net/projects/opencvlibrary/
- "Stack Blur: Fast But Goodlooking"
  http://incubator.quasimondo.com/processing/fast_blur_deluxe.php
*/

var CV = CV || {};
self.CV = CV;

CV.Image = function(width, height, data){
  this.width = width || 0;
  this.height = height || 0;
  this.data = data || [];
};

CV.grayscale = function(imageSrc, imageDst){
  var src = imageSrc.data, dst = imageDst.data, len = src.length,
      i = 0, j = 0;

  for (; i < len; i += 4){
    dst[j ++] =
      (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114 + 0.5) & 0xff;
  }

  imageDst.width = imageSrc.width;
  imageDst.height = imageSrc.height;

  return imageDst;
};

CV.threshold = function(imageSrc, imageDst, threshold){
  var src = imageSrc.data, dst = imageDst.data,
      len = src.length, tab = [], i;

  for (i = 0; i < 256; ++ i){
    tab[i] = i <= threshold? 0: 255;
  }

  for (i = 0; i < len; ++ i){
    dst[i] = tab[ src[i] ];
  }

  imageDst.width = imageSrc.width;
  imageDst.height = imageSrc.height;

  return imageDst;
};

CV.adaptiveThreshold = function(imageSrc, imageDst, kernelSize, threshold){
  var src = imageSrc.data, dst = imageDst.data, len = src.length, tab = [], i;

  CV.stackBoxBlur(imageSrc, imageDst, kernelSize);

  for (i = 0; i < 768; ++ i){
    tab[i] = (i - 255 <= -threshold)? 255: 0;
  }

  for (i = 0; i < len; ++ i){
    dst[i] = tab[ src[i] - dst[i] + 255 ];
  }

  imageDst.width = imageSrc.width;
  imageDst.height = imageSrc.height;

  return imageDst;
};

CV.otsu = function(imageSrc){
  var src = imageSrc.data, len = src.length, hist = [],
      threshold = 0, sum = 0, sumB = 0, wB = 0, wF = 0, max = 0,
      mu, between, i;

  for (i = 0; i < 256; ++ i){
    hist[i] = 0;
  }

  for (i = 0; i < len; ++ i){
    hist[ src[i] ] ++;
  }

  for (i = 0; i < 256; ++ i){
    sum += hist[i] * i;
  }

  for (i = 0; i < 256; ++ i){
    wB += hist[i];
    if (0 !== wB){

      wF = len - wB;
      if (0 === wF){
        break;
      }

      sumB += hist[i] * i;

      mu = (sumB / wB) - ( (sum - sumB) / wF );

      between = wB * wF * mu * mu;

      if (between > max){
        max = between;
        threshold = i;
      }
    }
  }

  return threshold;
};

CV.stackBoxBlurMult =
  [1, 171, 205, 293, 57, 373, 79, 137, 241, 27, 391, 357, 41, 19, 283, 265];

CV.stackBoxBlurShift =
  [0, 9, 10, 11, 9, 12, 10, 11, 12, 9, 13, 13, 10, 9, 13, 13];

CV.BlurStack = function(){
  this.color = 0;
  this.next = null;
};

CV.stackBoxBlur = function(imageSrc, imageDst, kernelSize){
  var src = imageSrc.data, dst = imageDst.data,
      height = imageSrc.height, width = imageSrc.width,
      heightMinus1 = height - 1, widthMinus1 = width - 1,
      size = kernelSize + kernelSize + 1, radius = kernelSize + 1,
      mult = CV.stackBoxBlurMult[kernelSize],
      shift = CV.stackBoxBlurShift[kernelSize],
      stack, stackStart, color, sum, pos, start, p, x, y, i;

  stack = stackStart = new CV.BlurStack();
  for (i = 1; i < size; ++ i){
    stack = stack.next = new CV.BlurStack();
  }
  stack.next = stackStart;

  pos = 0;

  for (y = 0; y < height; ++ y){
    start = pos;

    color = src[pos];
    sum = radius * color;

    stack = stackStart;
    for (i = 0; i < radius; ++ i){
      stack.color = color;
      stack = stack.next;
    }
    for (i = 1; i < radius; ++ i){
      stack.color = src[pos + i];
      sum += stack.color;
      stack = stack.next;
    }

    stack = stackStart;
    for (x = 0; x < width; ++ x){
      dst[pos ++] = (sum * mult) >>> shift;

      p = x + radius;
      p = start + (p < widthMinus1? p: widthMinus1);
      sum -= stack.color - src[p];

      stack.color = src[p];
      stack = stack.next;
    }
  }

  for (x = 0; x < width; ++ x){
    pos = x;
    start = pos + width;

    color = dst[pos];
    sum = radius * color;

    stack = stackStart;
    for (i = 0; i < radius; ++ i){
      stack.color = color;
      stack = stack.next;
    }
    for (i = 1; i < radius; ++ i){
      stack.color = dst[start];
      sum += stack.color;
      stack = stack.next;

      start += width;
    }

    stack = stackStart;
    for (y = 0; y < height; ++ y){
      dst[pos] = (sum * mult) >>> shift;

      p = y + radius;
      p = x + ( (p < heightMinus1? p: heightMinus1) * width );
      sum -= stack.color - dst[p];

      stack.color = dst[p];
      stack = stack.next;

      pos += width;
    }
  }

  return imageDst;
};

CV.gaussianBlur = function(imageSrc, imageDst, imageMean, kernelSize){
  var kernel = CV.gaussianKernel(kernelSize);

  imageDst.width = imageSrc.width;
  imageDst.height = imageSrc.height;

  imageMean.width = imageSrc.width;
  imageMean.height = imageSrc.height;

  CV.gaussianBlurFilter(imageSrc, imageMean, kernel, true);
  CV.gaussianBlurFilter(imageMean, imageDst, kernel, false);

  return imageDst;
};

CV.gaussianBlurFilter = function(imageSrc, imageDst, kernel, horizontal){
  var src = imageSrc.data, dst = imageDst.data,
      height = imageSrc.height, width = imageSrc.width,
      pos = 0, limit = kernel.length >> 1,
      cur, value, i, j, k;

  for (i = 0; i < height; ++ i){

    for (j = 0; j < width; ++ j){
      value = 0.0;

      for (k = -limit; k <= limit; ++ k){

        if (horizontal){
          cur = pos + k;
          if (j + k < 0){
            cur = pos;
          }
          else if (j + k >= width){
            cur = pos;
          }
        }else{
          cur = pos + (k * width);
          if (i + k < 0){
            cur = pos;
          }
          else if (i + k >= height){
            cur = pos;
          }
        }

        value += kernel[limit + k] * src[cur];
      }

      dst[pos ++] = horizontal? value: (value + 0.5) & 0xff;
    }
  }

  return imageDst;
};

CV.gaussianKernel = function(kernelSize){
  var tab =
    [ [1],
      [0.25, 0.5, 0.25],
      [0.0625, 0.25, 0.375, 0.25, 0.0625],
      [0.03125, 0.109375, 0.21875, 0.28125, 0.21875, 0.109375, 0.03125] ],
    kernel = [], center, sigma, scale2X, sum, x, i;

  if ( (kernelSize <= 7) && (kernelSize % 2 === 1) ){
    kernel = tab[kernelSize >> 1];
  }else{
    center = (kernelSize - 1.0) * 0.5;
    sigma = 0.8 + (0.3 * (center - 1.0) );
    scale2X = -0.5 / (sigma * sigma);
    sum = 0.0;
    for (i = 0; i < kernelSize; ++ i){
      x = i - center;
      sum += kernel[i] = Math.exp(scale2X * x * x);
    }
    sum = 1 / sum;
    for (i = 0; i < kernelSize; ++ i){
      kernel[i] *= sum;
    }
  }

  return kernel;
};

CV.findContours = function(imageSrc, binary){
  var width = imageSrc.width, height = imageSrc.height, contours = [],
      src, deltas, pos, pix, nbd, outer, hole, i, j;

  src = CV.binaryBorder(imageSrc, binary);

  deltas = CV.neighborhoodDeltas(width + 2);

  pos = width + 3;
  nbd = 1;

  for (i = 0; i < height; ++ i, pos += 2){

    for (j = 0; j < width; ++ j, ++ pos){
      pix = src[pos];

      if (0 !== pix){
        outer = hole = false;

        if (1 === pix && 0 === src[pos - 1]){
          outer = true;
        }
        else if (pix >= 1 && 0 === src[pos + 1]){
          hole = true;
        }

        if (outer || hole){
          ++ nbd;

          contours.push( CV.borderFollowing(src, pos, nbd, {x: j, y: i}, hole, deltas) );
        }
      }
    }
  }

  return contours;
};

CV.borderFollowing = function(src, pos, nbd, point, hole, deltas){
  var contour = [], pos1, pos3, pos4, s, s_end, s_prev;

  contour.hole = hole;

  s = s_end = hole? 0: 4;
  do{
    s = (s - 1) & 7;
    pos1 = pos + deltas[s];
    if (src[pos1] !== 0){
      break;
    }
  }while(s !== s_end);

  if (s === s_end){
    src[pos] = -nbd;
    contour.push( {x: point.x, y: point.y} );

  }else{
    pos3 = pos;
    s_prev = s ^ 4;

    while(true){
      s_end = s;

      do{
        pos4 = pos3 + deltas[++ s];
      }while(src[pos4] === 0);

      s &= 7;

      if ( ( (s - 1) >>> 0) < (s_end >>> 0) ){
        src[pos3] = -nbd;
      }
      else if (src[pos3] === 1){
        src[pos3] = nbd;
      }

      contour.push( {x: point.x, y: point.y} );

      s_prev = s;

      point.x += CV.neighborhood[s][0];
      point.y += CV.neighborhood[s][1];

      if ( (pos4 === pos) && (pos3 === pos1) ){
        break;
      }

      pos3 = pos4;
      s = (s + 4) & 7;
    }
  }

  return contour;
};

CV.neighborhood =
  [ [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1] ];

CV.neighborhoodDeltas = function(width){
  var deltas = [], len = CV.neighborhood.length, i = 0;

  for (; i < len; ++ i){
    deltas[i] = CV.neighborhood[i][0] + (CV.neighborhood[i][1] * width);
  }

  return deltas.concat(deltas);
};

CV.approxPolyDP = function(contour, epsilon){
  var slice = {start_index: 0, end_index: 0},
      right_slice = {start_index: 0, end_index: 0},
      poly = [], stack = [], len = contour.length,
      pt, start_pt, end_pt, dist, max_dist, le_eps,
      dx, dy, i, j, k;

  epsilon *= epsilon;

  k = 0;

  for (i = 0; i < 3; ++ i){
    max_dist = 0;

    k = (k + right_slice.start_index) % len;
    start_pt = contour[k];
    if (++ k === len) {k = 0;}

    for (j = 1; j < len; ++ j){
      pt = contour[k];
      if (++ k === len) {k = 0;}

      dx = pt.x - start_pt.x;
      dy = pt.y - start_pt.y;
      dist = dx * dx + dy * dy;

      if (dist > max_dist){
        max_dist = dist;
        right_slice.start_index = j;
      }
    }
  }

  if (max_dist <= epsilon){
    poly.push( {x: start_pt.x, y: start_pt.y} );

  }else{
    slice.start_index = k;
    slice.end_index = (right_slice.start_index += slice.start_index);

    right_slice.start_index -= right_slice.start_index >= len? len: 0;
    right_slice.end_index = slice.start_index;
    if (right_slice.end_index < right_slice.start_index){
      right_slice.end_index += len;
    }

    stack.push( {start_index: right_slice.start_index, end_index: right_slice.end_index} );
    stack.push( {start_index: slice.start_index, end_index: slice.end_index} );
  }

  while(stack.length !== 0){
    slice = stack.pop();

    end_pt = contour[slice.end_index % len];
    start_pt = contour[k = slice.start_index % len];
    if (++ k === len) {k = 0;}

    if (slice.end_index <= slice.start_index + 1){
      le_eps = true;

    }else{
      max_dist = 0;

      dx = end_pt.x - start_pt.x;
      dy = end_pt.y - start_pt.y;

      for (i = slice.start_index + 1; i < slice.end_index; ++ i){
        pt = contour[k];
        if (++ k === len) {k = 0;}

        dist = Math.abs( (pt.y - start_pt.y) * dx - (pt.x - start_pt.x) * dy);

        if (dist > max_dist){
          max_dist = dist;
          right_slice.start_index = i;
        }
      }

      le_eps = max_dist * max_dist <= epsilon * (dx * dx + dy * dy);
    }

    if (le_eps){
      poly.push( {x: start_pt.x, y: start_pt.y} );

    }else{
      right_slice.end_index = slice.end_index;
      slice.end_index = right_slice.start_index;

      stack.push( {start_index: right_slice.start_index, end_index: right_slice.end_index} );
      stack.push( {start_index: slice.start_index, end_index: slice.end_index} );
    }
  }

  return poly;
};

CV.warp = function(imageSrc, imageDst, contour, warpSize){
  var src = imageSrc.data, dst = imageDst.data,
      width = imageSrc.width, height = imageSrc.height,
      pos = 0,
      sx1, sx2, dx1, dx2, sy1, sy2, dy1, dy2, p1, p2, p3, p4,
      m, r, s, t, u, v, w, x, y, i, j;

  m = CV.getPerspectiveTransform(contour, warpSize - 1);

  r = m[8];
  s = m[2];
  t = m[5];

  for (i = 0; i < warpSize; ++ i){
    r += m[7];
    s += m[1];
    t += m[4];

    u = r;
    v = s;
    w = t;

    for (j = 0; j < warpSize; ++ j){
      u += m[6];
      v += m[0];
      w += m[3];

      x = v / u;
      y = w / u;

      sx1 = x >>> 0;
      sx2 = (sx1 === width - 1)? sx1: sx1 + 1;
      dx1 = x - sx1;
      dx2 = 1.0 - dx1;

      sy1 = y >>> 0;
      sy2 = (sy1 === height - 1)? sy1: sy1 + 1;
      dy1 = y - sy1;
      dy2 = 1.0 - dy1;

      p1 = p2 = sy1 * width;
      p3 = p4 = sy2 * width;

      dst[pos ++] =
        (dy2 * (dx2 * src[p1 + sx1] + dx1 * src[p2 + sx2]) +
         dy1 * (dx2 * src[p3 + sx1] + dx1 * src[p4 + sx2]) ) & 0xff;

    }
  }

  imageDst.width = warpSize;
  imageDst.height = warpSize;

  return imageDst;
};

CV.getPerspectiveTransform = function(src, size){
  var rq = CV.square2quad(src);

  rq[0] /= size;
  rq[1] /= size;
  rq[3] /= size;
  rq[4] /= size;
  rq[6] /= size;
  rq[7] /= size;

  return rq;
};

CV.square2quad = function(src){
  var sq = [], px, py, dx1, dx2, dy1, dy2, den;

  px = src[0].x - src[1].x + src[2].x - src[3].x;
  py = src[0].y - src[1].y + src[2].y - src[3].y;

  if (0 === px && 0 === py){
    sq[0] = src[1].x - src[0].x;
    sq[1] = src[2].x - src[1].x;
    sq[2] = src[0].x;
    sq[3] = src[1].y - src[0].y;
    sq[4] = src[2].y - src[1].y;
    sq[5] = src[0].y;
    sq[6] = 0;
    sq[7] = 0;
    sq[8] = 1;

  }else{
    dx1 = src[1].x - src[2].x;
    dx2 = src[3].x - src[2].x;
    dy1 = src[1].y - src[2].y;
    dy2 = src[3].y - src[2].y;
    den = dx1 * dy2 - dx2 * dy1;

    sq[6] = (px * dy2 - dx2 * py) / den;
    sq[7] = (dx1 * py - px * dy1) / den;
    sq[8] = 1;
    sq[0] = src[1].x - src[0].x + sq[6] * src[1].x;
    sq[1] = src[3].x - src[0].x + sq[7] * src[3].x;
    sq[2] = src[0].x;
    sq[3] = src[1].y - src[0].y + sq[6] * src[1].y;
    sq[4] = src[3].y - src[0].y + sq[7] * src[3].y;
    sq[5] = src[0].y;
  }

  return sq;
};

CV.isContourConvex = function(contour){
  var orientation = 0, convex = true,
      len = contour.length, i = 0, j = 0,
      cur_pt, prev_pt, dxdy0, dydx0, dx0, dy0, dx, dy;

  prev_pt = contour[len - 1];
  cur_pt = contour[0];

  dx0 = cur_pt.x - prev_pt.x;
  dy0 = cur_pt.y - prev_pt.y;

  for (; i < len; ++ i){
    if (++ j === len) {j = 0;}

    prev_pt = cur_pt;
    cur_pt = contour[j];

    dx = cur_pt.x - prev_pt.x;
    dy = cur_pt.y - prev_pt.y;
    dxdy0 = dx * dy0;
    dydx0 = dy * dx0;

    orientation |= dydx0 > dxdy0? 1: (dydx0 < dxdy0? 2: 3);

    if (3 === orientation){
        convex = false;
        break;
    }

    dx0 = dx;
    dy0 = dy;
  }

  return convex;
};

CV.perimeter = function(poly){
  var len = poly.length, i = 0, j = len - 1,
      p = 0.0, dx, dy;

  for (; i < len; j = i ++){
    dx = poly[i].x - poly[j].x;
    dy = poly[i].y - poly[j].y;

    p += Math.sqrt(dx * dx + dy * dy) ;
  }

  return p;
};

CV.minEdgeLength = function(poly){
  var len = poly.length, i = 0, j = len - 1,
      min = Infinity, d, dx, dy;

  for (; i < len; j = i ++){
    dx = poly[i].x - poly[j].x;
    dy = poly[i].y - poly[j].y;

    d = dx * dx + dy * dy;

    if (d < min){
      min = d;
    }
  }

  return Math.sqrt(min);
};

CV.countNonZero = function(imageSrc, square){
  var src = imageSrc.data, height = square.height, width = square.width,
      pos = square.x + (square.y * imageSrc.width),
      span = imageSrc.width - width,
      nz = 0, i, j;

  for (i = 0; i < height; ++ i){

    for (j = 0; j < width; ++ j){

      if ( 0 !== src[pos ++] ){
        ++ nz;
      }
    }

    pos += span;
  }

  return nz;
};

CV.binaryBorder = function(imageSrc, dst){
  var src = imageSrc.data, height = imageSrc.height, width = imageSrc.width,
      posSrc = 0, posDst = 0, i, j;

  for (j = -2; j < width; ++ j){
    dst[posDst ++] = 0;
  }

  for (i = 0; i < height; ++ i){
    dst[posDst ++] = 0;

    for (j = 0; j < width; ++ j){
      dst[posDst ++] = (0 === src[posSrc ++]? 0: 1);
    }

    dst[posDst ++] = 0;
  }

  for (j = -2; j < width; ++ j){
    dst[posDst ++] = 0;
  }

  return dst;
};

})();
(function(){/*
Copyright (c) 2020 Damiano Falcioni
Copyright (c) 2011 Juan Mellado

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/

/*
References:
- "ArUco: a minimal library for Augmented Reality applications based on OpenCv"
  http://www.uco.es/investiga/grupos/ava/node/26
- "js-aruco: a port to JavaScript of the ArUco library"
  https://github.com/jcmellado/js-aruco
*/

var AR = {};
var CV = self.CV;
self.AR = AR;

AR.DICTIONARIES = {};

AR.Dictionary = function (dicName) {
  this.codes = {};
  this.codeList = [];
  this.tau = 0;
  this._initialize(dicName);
};

AR.Dictionary.prototype._initialize = function (dicName) {
  this.codes = {};
  this.codeList = [];
  this.tau = 0;
  this.nBits = 0;
  this.markSize = 0;
  this.dicName = dicName;
  var dictionary = AR.DICTIONARIES[dicName];
  if (!dictionary)
    throw 'The dictionary "' + dicName + '" is not recognized.';
  
  this.nBits = dictionary.nBits;
  this.markSize = Math.sqrt(dictionary.nBits) + 2;
  for (var i = 0; i < dictionary.codeList.length; i++) {
    var code = null;
    if (typeof dictionary.codeList[i] === 'number')
      code = this._hex2bin(dictionary.codeList[i], dictionary.nBits);
    if (typeof dictionary.codeList[i] === 'string')
      code = this._hex2bin(parseInt(dictionary.codeList[i], 16), dictionary.nBits);
    if (Array.isArray(dictionary.codeList[i])) 
      code = this._bytes2bin(dictionary.codeList[i], dictionary.nBits);
    if (code === null) 
      throw 'Invalid code ' + i + ' in dictionary ' + dicName + ': ' + JSON.stringify(dictionary.codeList[i]);
    if (code.length != dictionary.nBits)
      throw 'The code ' + i + ' in dictionary ' + dicName + ' is not ' +  dictionary.nBits + ' bits long but ' + code.length + ': ' + code;
    this.codeList.push(code);
    this.codes[code] = {
      id: i
    };
  }
  this.tau = dictionary.tau || this._calculateTau();
};

AR.Dictionary.prototype.find = function (bits) {
  var val = '',
    i, j;
  for (i = 0; i < bits.length; i++) {
    var bitRow = bits[i];
    for (j = 0; j < bitRow.length; j++) {
      val += bitRow[j];
    }
  }
  var minFound = this.codes[val];
  if (minFound)
    return {
      id: minFound.id,
      distance: 0
    };

  for (i = 0; i < this.codeList.length; i++) {
    var code = this.codeList[i];
    var distance = this._hammingDistance(val, code);
    if (this._hammingDistance(val, code) < this.tau) {
      if (!minFound || minFound.distance > distance) {
        minFound = {
          id: this.codes[code].id,
          distance: distance
        };
      }
    }
  }
  return minFound;
};

AR.Dictionary.prototype._hex2bin = function (hex, nBits) {
  return hex.toString(2).padStart(nBits, '0');
};

AR.Dictionary.prototype._bytes2bin = function (byteList, nBits) {
  var bits = '', byte;
  for (byte of byteList) {
    bits += byte.toString(2).padStart(bits.length + 8 > nBits?nBits - bits.length:8, '0');
  }
  return bits;
};

AR.Dictionary.prototype._hammingDistance = function (str1, str2) {
  if (str1.length != str2.length)
    throw 'Hamming distance calculation require inputs of the same length';
  var distance = 0,
    i;
  for (i = 0; i < str1.length; i++)
    if (str1[i] !== str2[i])
      distance += 1;
  return distance;
};

AR.Dictionary.prototype._calculateTau = function () {
  var tau = Number.MAX_VALUE;
  for(var i=0;i<this.codeList.length;i++)
    for(var j=i+1;j<this.codeList.length;j++) {
      var distance = this._hammingDistance(this.codeList[i], this.codeList[j]);
      tau = distance < tau ? distance : tau;
    }
  return tau;
};

AR.Dictionary.prototype.generateSVG = function (id) {
  var code = this.codeList[id];
  if (code == null)
    throw 'The id "' + id + '" is not valid for the dictionary "' + this.dicName + '". ID must be between 0 and ' + (this.codeList.length-1) + ' included.';
  var size = this.markSize - 2;
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+ (size+4) + ' ' + (size+4) + '">';
  svg += '<rect x="0" y="0" width="' + (size+4) + '" height="' + (size+4) + '" fill="white"/>';
  svg += '<rect x="1" y="1" width="' + (size+2) + '" height="' + (size+2) + '" fill="black"/>';
  for(var y=0;y<size;y++) {
    for(var x=0;x<size;x++) {
      if (code[y*size+x]=='1') 
        svg += '<rect x="' + (x+2) + '" y="' + (y+2) + '" width="1" height="1" fill="white"/>';
    }
  }
  svg += '</svg>';
  return svg;
};

AR.Marker = function (id, corners, hammingDistance) {
  this.id = id;
  this.corners = corners;
  this.hammingDistance = hammingDistance;
};

AR.Detector = function (config) {
  config = config || {};
  this.grey = new CV.Image();
  this.thres = new CV.Image();
  this.homography = new CV.Image();
  this.binary = [];
  this.contours = [];
  this.polys = [];
  this.candidates = [];
  config.dictionaryName = config.dictionaryName || 'ARUCO_MIP_36h12';
  this.dictionary = new AR.Dictionary(config.dictionaryName);
  this.dictionary.tau = config.maxHammingDistance != null ? config.maxHammingDistance : this.dictionary.tau;
};

AR.Detector.prototype.detectImage = function (width, height, data) {
  return this.detect({
    width: width,
    height: height,
    data: data
  });
};

AR.Detector.prototype.detectStreamInit = function (width, height, callback) {
  this.streamConfig = {};
  this.streamConfig.width = width;
  this.streamConfig.height = height;
  this.streamConfig.imageSize = width * height * 4; //provided image must be a sequence of rgba bytes (4 bytes represent a pixel)
  this.streamConfig.index = 0;
  this.streamConfig.imageData = new Uint8ClampedArray(this.streamConfig.imageSize);
  this.streamConfig.callback = callback || function (image, markerList) {};
};

//accept data chunks of different sizes
AR.Detector.prototype.detectStream = function (data) {
  for (var i = 0; i < data.length; i++) {
    this.streamConfig.imageData[this.streamConfig.index] = data[i];
    this.streamConfig.index = (this.streamConfig.index + 1) % this.streamConfig.imageSize;
    if (this.streamConfig.index == 0) {
      var image = {
        width: this.streamConfig.width,
        height: this.streamConfig.height,
        data: this.streamConfig.imageData
      };
      var markerList = this.detect(image);
      this.streamConfig.callback(image, markerList);
    }
  }
};

AR.Detector.prototype.detectMJPEGStreamInit = function (width, height, callback, decoderFn) {
  this.mjpeg = {
    decoderFn: decoderFn,
    chunks: [],
    SOI: [0xff, 0xd8],
    EOI: [0xff, 0xd9]
  };
  this.detectStreamInit(width, height, callback);
};

AR.Detector.prototype.detectMJPEGStream = function (chunk) {
  var eoiPos = chunk.findIndex(function (element, index, array) {
    return this.mjpeg.EOI[0] == element && array.length > index + 1 && this.mjpeg.EOI[1] == array[index + 1];
  });
  var soiPos = chunk.findIndex(function (element, index, array) {
    return this.mjpeg.SOI[0] == element && array.length > index + 1 && this.mjpeg.SOI[1] == array[index + 1];
  });

  if (eoiPos === -1) {
    this.mjpeg.chunks.push(chunk);
  } else {
    var part1 = chunk.slice(0, eoiPos + 2);
    if (part1.length) {
      this.mjpeg.chunks.push(part1);
    }
    if (this.mjpeg.chunks.length) {
      var jpegImage = this.mjpeg.chunks.flat();
      var rgba = this.mjpeg.decoderFn(jpegImage);
      this.detectStream(rgba);
    }
    this.mjpeg.chunks = [];
  }
  if (soiPos > -1) {
    this.mjpeg.chunks = [];
    this.mjpeg.chunks.push(chunk.slice(soiPos));
  }
};

AR.Detector.prototype.detect = function (image) {
  CV.grayscale(image, this.grey);
  CV.adaptiveThreshold(this.grey, this.thres, this.kw || 2, this.kt || 7);

  this.contours = CV.findContours(this.thres, this.binary);
  //Scale Fix: https://stackoverflow.com/questions/35936397/marker-detection-on-paper-sheet-using-javascript
  //this.candidates = this.findCandidates(this.contours, image.width * 0.20, 0.05, 10);
  this.candidates = this.findCandidates(this.contours, image.width * 0.01, 0.05, 10);
  this.candidates = this.clockwiseCorners(this.candidates);
  this.candidates = this.notTooNear(this.candidates, 10);

  return this.findMarkers(this.grey, this.candidates, 49);
};

AR.Detector.prototype.findCandidates = function (contours, minSize, epsilon, minLength) {
  var candidates = [],
    len = contours.length,
    contour, poly, i;

  this.polys = [];

  for (i = 0; i < len; ++i) {
    contour = contours[i];

    if (contour.length >= minSize) {
      poly = CV.approxPolyDP(contour, contour.length * epsilon);

      this.polys.push(poly);

      if ((4 === poly.length) && (CV.isContourConvex(poly))) {

        if (CV.minEdgeLength(poly) >= minLength) {
          candidates.push(poly);
        }
      }
    }
  }

  return candidates;
};

AR.Detector.prototype.clockwiseCorners = function (candidates) {
  var len = candidates.length,
    dx1, dx2, dy1, dy2, swap, i;

  for (i = 0; i < len; ++i) {
    dx1 = candidates[i][1].x - candidates[i][0].x;
    dy1 = candidates[i][1].y - candidates[i][0].y;
    dx2 = candidates[i][2].x - candidates[i][0].x;
    dy2 = candidates[i][2].y - candidates[i][0].y;

    if ((dx1 * dy2 - dy1 * dx2) < 0) {
      swap = candidates[i][1];
      candidates[i][1] = candidates[i][3];
      candidates[i][3] = swap;
    }
  }

  return candidates;
};

AR.Detector.prototype.notTooNear = function (candidates, minDist) {
  var notTooNear = [],
    len = candidates.length,
    dist, dx, dy, i, j, k;

  for (i = 0; i < len; ++i) {

    for (j = i + 1; j < len; ++j) {
      dist = 0;

      for (k = 0; k < 4; ++k) {
        dx = candidates[i][k].x - candidates[j][k].x;
        dy = candidates[i][k].y - candidates[j][k].y;

        dist += dx * dx + dy * dy;
      }

      if ((dist / 4) < (minDist * minDist)) {

        if (CV.perimeter(candidates[i]) < CV.perimeter(candidates[j])) {
          candidates[i].tooNear = true;
        } else {
          candidates[j].tooNear = true;
        }
      }
    }
  }

  for (i = 0; i < len; ++i) {
    if (!candidates[i].tooNear) {
      notTooNear.push(candidates[i]);
    }
  }

  return notTooNear;
};

AR.Detector.prototype.findMarkers = function (imageSrc, candidates, warpSize) {
  var markers = [],
    len = candidates.length,
    candidate, marker, i;

  for (i = 0; i < len; ++i) {
    candidate = candidates[i];

    CV.warp(imageSrc, this.homography, candidate, warpSize);

    CV.threshold(this.homography, this.homography, CV.otsu(this.homography));

    marker = this.getMarker(this.homography, candidate);
    if (marker) {
      markers.push(marker);
    }
  }

  return markers;
};

AR.Detector.prototype.getMarker = function (imageSrc, candidate) {
  var markSize = this.dictionary.markSize;
  var width = (imageSrc.width / markSize) >>> 0,
    minZero = (width * width) >> 1,
    bits = [],
    rotations = [],
    square, inc, i, j;

  for (i = 0; i < markSize; ++i) {
    inc = (0 === i || (markSize - 1) === i) ? 1 : (markSize - 1);

    for (j = 0; j < markSize; j += inc) {
      square = {
        x: j * width,
        y: i * width,
        width: width,
        height: width
      };
      if (CV.countNonZero(imageSrc, square) > minZero) {
        return null;
      }
    }
  }

  for (i = 0; i < markSize - 2; ++i) {
    bits[i] = [];

    for (j = 0; j < markSize - 2; ++j) {
      square = {
        x: (j + 1) * width,
        y: (i + 1) * width,
        width: width,
        height: width
      };

      bits[i][j] = CV.countNonZero(imageSrc, square) > minZero ? 1 : 0;
    }
  }

  rotations[0] = bits;

  var foundMin = null;
  var rot = 0;
  for (i = 0; i < 4; i++) {
    var found = this.dictionary.find(rotations[i]);
    if (found && (foundMin === null || found.distance < foundMin.distance)) {
      foundMin = found;
      rot = i;
      if (foundMin.distance === 0)
        break;
    }
    rotations[i + 1] = this.rotate(rotations[i]);
  }

  if (foundMin)
    return new AR.Marker(foundMin.id, this.rotate2(candidate, 4 - rot), foundMin.distance);

  return null;
};

AR.Detector.prototype.rotate = function (src) {
  var dst = [],
    len = src.length,
    i, j;

  for (i = 0; i < len; ++i) {
    dst[i] = [];
    for (j = 0; j < src[i].length; ++j) {
      dst[i][j] = src[src[i].length - j - 1][i];
    }
  }

  return dst;
};

AR.Detector.prototype.rotate2 = function (src, rotation) {
  var dst = [],
    len = src.length,
    i;

  for (i = 0; i < len; ++i) {
    dst[i] = src[(rotation + i) % len];
  }

  return dst;
};

})();
/* Camera side: find printed cards, work out where the camera is, say how good the fix is. Units mm and pixels. */
(function (root) {
const AR = root.AR;
let det = null;
function setup(codes) { AR.DICTIONARIES.KSS = { nBits: 16, tau: 1, codeList: codes }; det = new AR.Detector({ dictionaryName: 'KSS', maxHammingDistance: 0 }); }
function gray(img) { const d = img.data, g = new Uint8Array(img.width * img.height); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return g; }
// corners to a fraction of a pixel: fit a straight line to each edge of the black square, then intersect
function refine(g, W, H, C) {
  const px = (x, y) => { if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return NaN; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, i = b * W + a; return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + W] * (1 - u) + g[i + W + 1] * u) * v; };
  const cx = C.reduce((s, p) => s + p.x, 0) / 4, cy = C.reduce((s, p) => s + p.y, 0) / 4; let P = C.map(p => [p.x, p.y]);
  for (let it = 0; it < 3; it++) { const lines = [];
    for (let e = 0; e < 4; e++) { const a = P[e], b = P[(e + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 8) return null; let nx = -dy / L, ny = dx / L; if ((cx - a[0]) * nx + (cy - a[1]) * ny > 0) { nx = -nx; ny = -ny; } const R = it ? 2.5 : Math.min(6, Math.max(2.5, L * .07)), pts = [], N = Math.min(60, Math.max(10, Math.round(L * .7)));
      for (let s = 0; s < N; s++) { const t = .12 + .76 * s / (N - 1), x = a[0] + dx * t, y = a[1] + dy * t; let best = 0, bk = 0; const v = [], st = .5, K = Math.round(R / st); for (let k = -K - 1; k <= K + 1; k++) v.push(px(x + nx * k * st, y + ny * k * st)); const gr = []; for (let k = 1; k < v.length - 1; k++) { const q = v[k + 1] - v[k - 1]; gr.push(q); if (q > best) { best = q; bk = k - 1; } } if (!(best > 12)) continue; let sw = 0, sx = 0; for (let k = Math.max(0, bk - 3); k <= Math.min(gr.length - 1, bk + 3); k++) { const q = Math.max(0, gr[k]); sw += q; sx += q * k; } const o = (sx / sw - K) * st; pts.push([x + nx * o, y + ny * o]); }
      if (pts.length < 6) return null; let use = pts, l; for (let r = 0; r < 3; r++) { const mx = use.reduce((s, p) => s + p[0], 0) / use.length, my = use.reduce((s, p) => s + p[1], 0) / use.length; let xx = 0, xy = 0, yy = 0; for (const p of use) { const a = p[0] - mx, b = p[1] - my; xx += a * a; xy += a * b; yy += b * b; } const th = .5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(th), uy = Math.sin(th); l = [-uy, ux, -(-uy * mx + ux * my)]; const rs = use.map(p => Math.abs(l[0] * p[0] + l[1] * p[1] + l[2])), sd = Math.sqrt(rs.reduce((s, x) => s + x * x, 0) / rs.length); const k = use.filter((p, i) => rs[i] <= Math.max(.15, 2 * sd)); if (k.length < 6 || k.length === use.length) break; use = k; } lines.push(l); }
    P = [0, 1, 2, 3].map(i => { const a = lines[(i + 3) % 4], b = lines[i], d = a[0] * b[1] - a[1] * b[0]; return [(a[1] * b[2] - b[1] * a[2]) / d, (a[2] * b[0] - b[2] * a[0]) / d]; }); if (P.some((p, i) => !isFinite(p[0]) || Math.hypot(p[0] - C[i].x, p[1] - C[i].y) > 14)) return null; }
  return P;
}
// find cards in an RGBA image; `small` is an optional reduced copy for speed
// a still photo gets a thorough look: smaller copies sharpen soft or grainy edges, wider windows cope with blur
  function halve(im) { const W = im.width >> 1, H = im.height >> 1, d = new Uint8ClampedArray(W * H * 4), s = im.data, w = im.width * 4; for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) { const i = y * 2 * w + x * 8; for (let k = 0; k < 3; k++) d[o + k] = (s[i + k] + s[i + 4 + k] + s[i + w + k] + s[i + w + 4 + k]) >> 2; d[o + 3] = 255; } return { width: W, height: H, data: d }; }
  function look(im, k, kw, kt, out, tag) { det.kw = kw; det.kt = kt; let ms = []; try { ms = det.detect(im); } catch (e) { } det.kw = det.kt = 0; for (const m of ms) { const c = m.corners.map(p => ({ x: (p.x + .5) * k - .5, y: (p.y + .5) * k - .5 })); if (!out.has(m.id + 1)) out.set(m.id + 1, { c, tag }); } }
  function level(img) { const h = new Uint32Array(256), d = img.data; let n = 0; for (let i = 0; i < d.length; i += 116) { h[d[i + 1]]++; n++; } let a = 0, b = 255, c = 0; while (a < 255 && (c += h[a]) < n * .01) a++; c = 0; while (b > 0 && (c += h[b]) < n * .01) b--; if (b - a > 110 || b - a < 12) return img; const L = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) L[i] = (i - a) * 235 / (b - a) + 10; const o = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i += 4) { o[i] = L[d[i]]; o[i + 1] = L[d[i + 1]]; o[i + 2] = L[d[i + 2]]; o[i + 3] = 255; } return { width: img.width, height: img.height, data: o }; }
  function photo(img) { img = level(img); const P = [img]; while (Math.max(P[P.length - 1].width, P[P.length - 1].height) > 700) P.push(halve(P[P.length - 1])); const raw = new Map(); for (let l = 0; l < P.length; l++) { if (P[l].width > 2200 || P[l].height > 2200) continue; for (const [kw, kt] of [[2, 7], [4, 5], [10, 7]]) look(P[l], img.width / P[l].width, kw, kt, raw, l); } if (raw.size < 2) for (const [kw, kt] of [[2, 7], [4, 5]]) look(img, 1, kw, kt, raw, 0);
    // corners are measured on the sharpest copy that gives a clean fit
    const out = [], gs = P.map(p => gray(p)), S = l => img.width / P[l].width, fit = (l, c) => { const k = S(l), r = refine(gs[l], P[l].width, P[l].height, c.map(p => ({ x: (p[0] + .5) / k - .5, y: (p[1] + .5) / k - .5 }))); return r && r.map(q => [(q[0] + .5) * k - .5, (q[1] + .5) * k - .5]); };
    for (const [id, m] of raw) { const c0 = m.c.map(p => [p.x, p.y]); let c = null; for (let l = m.tag; l >= 0; l--) { const r = fit(l, c || c0), o = c || c0; if (r && Math.max(...r.map((q, i) => Math.hypot(q[0] - o[i][0], q[1] - o[i][1]))) < 5 * S(l)) c = r; else if (c) break; } for (let l = m.tag + 1; l < P.length && !c; l++) c = fit(l, c0); if (!c) continue;
      const g = gs[0], W = P[0].width, H = P[0].height, w = []; for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, R = Math.min(24, L * .12), z = []; for (let s = 1; s < 12; s++) { const v = []; for (let k = -R; k <= R; k++) { const x = Math.round(a[0] + dx * s / 12 + nx * k), y = Math.round(a[1] + dy * s / 12 + ny * k); if (x >= 0 && y >= 0 && x < W && y < H) v.push(g[y * W + x]); } if (v.length < 8) continue; const lo = Math.min(...v), hi = Math.max(...v); if (hi - lo < 25) continue; z.push(v.filter(q => q > lo + .25 * (hi - lo) && q < hi - .25 * (hi - lo)).length); } z.sort((p, q) => p - q); if (z.length) w.push(z[z.length >> 1]); }
      out.push({ id, c, soft: w.length ? Math.max(...w) : 0 }); } return out; }
  function find(img, small) { const g = gray(img), out = new Map(); for (const s of small === true ? [img] : small ? [img, small] : [img]) { const k = img.width / s.width; let ms = []; try { ms = det.detect(s); } catch (e) { } for (const m of ms) { const c = m.corners.map(p => ({ x: (p.x + .5) * k - .5, y: (p.y + .5) * k - .5 })), r = refine(g, img.width, img.height, c); if (!r) continue; const a = Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % 4]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); const o = out.get(m.id + 1); if (!o || a > o.a) out.set(m.id + 1, { id: m.id + 1, c: r, a }); } } return [...out.values()]; }
const rot = r => { r = r.slice(0, 3); const t = Math.hypot(...r); if (t < 1e-9) return [1, -r[2], r[1], r[2], 1, -r[0], -r[1], r[0], 1]; const [x, y, z] = r.map(v => v / t), c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const irot = R => { const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), t = Math.acos(c); let v = [R[7] - R[5], R[2] - R[6], R[3] - R[1]]; const m = Math.hypot(...v); if (m > 1e-6) return v.map(x => x / m * t); if (t < 1e-6) return [0, 0, 0]; v = [Math.sqrt(Math.max(0, (R[0] + 1) / 2)), Math.sqrt(Math.max(0, (R[4] + 1) / 2)), Math.sqrt(Math.max(0, (R[8] + 1) / 2))]; if (R[1] < 0) v[1] = -v[1]; if (R[2] < 0) v[2] = -v[2]; return v.map(x => x * t); };
const apply = (R, t, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + t[2]];
function gauss(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;[M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-14) return null; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; } } return M.map((r, i) => r[n] / r[i]); }
function homog(a, b) { const A = [], B = []; for (let i = 0; i < 4; i++) { const [x, y] = a[i], [u, v] = b[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); } const h = gauss(A, B); return h && [...h, 1]; }
// cards: model positions; seen: found cards; f0: focal guess in px; free: let the focal length settle too
function solve(cards, seen, W, H, f0, free, start) { seen = seen.filter(s => cards.some(c => c.id === s.id)); let p = solve1(cards, seen, W, H, f0, free, start); const lim = Math.max(1.6, W / 1600); while (p && p.rms > lim && seen.length > 1) { let b = null; for (const s of seen) { const r = solve1(cards, seen.filter(x => x !== s), W, H, f0, free, start); if (r && (!b || r.rms < b.p.rms)) b = { p: r, s }; } if (!b) break; seen = seen.filter(x => x !== b.s); p = b.p; } return p && p.rms <= lim * 2 ? p : null; }
function solve1(cards, seen, W, H, f0, free, start) {
  const obs = []; for (const s of seen) { const c = cards.find(c => c.id === s.id); if (c) c.c.forEach((p, i) => obs.push([p, s.c[i], s.id])); } if (!obs.length) return null; const cx = W / 2, cy = H / 2, wt = free ? free : 1e6;
  const resid = q => { const R = rot(q), t = q.slice(3, 6), f = f0 * Math.exp(q[6]), r = []; for (const [p, o] of obs) { const c = apply(R, t, p); if (c[2] < 1) { r.push(1e4, 1e4); continue; } r.push(f * c[0] / c[2] + cx - o[0], f * c[1] / c[2] + cy - o[1]); } r.push(q[6] * wt); return r; };
  const cost = r => r.reduce((s, x) => s + x * x, 0), run = q => { let r = resid(q), c = cost(r), l = 1e-3, J; for (let it = 0; it < 60; it++) { const h = [1e-6, 1e-6, 1e-6, 1e-3, 1e-3, 1e-3, 1e-6]; J = h.map((d, k) => { const p = q.slice(); p[k] += d; const s = resid(p); p[k] -= 2 * d; const m = resid(p); return s.map((x, i) => (x - m[i]) / (2 * d)); }); const A = J.map(a => J.map(b => a.reduce((s, x, i) => s + x * b[i], 0))), g = J.map(a => -a.reduce((s, x, i) => s + x * r[i], 0)); let ok = false; for (let k = 0; k < 8; k++) { const d = gauss(A.map((a, i) => a.map((x, j) => i === j ? x * (1 + l) + 1e-12 : x)), g); if (d) { const n = q.map((x, i) => x + d[i]), rn = resid(n), cn = cost(rn); if (cn < c) { ok = c - cn > 1e-9 * c; q = n; r = rn; c = cn; l = Math.max(l / 5, 1e-9); break; } } l *= 6; } if (!ok) break; } return { q, r, c, J }; };
  const starts = []; if (start) starts.push(start.slice(0, 6).concat(0));
  for (const s of seen) { const c = cards.find(c => c.id === s.id); if (!c) continue; const E = 10, M = c.m, h = homog([[E, E], [E, E + M], [E + M, E + M], [E + M, E]], s.c.map(p => [(p[0] - cx) / f0, (p[1] - cy) / f0])); if (!h) continue; let a = [h[0], h[3], h[6]], b = [h[1], h[4], h[7]], t = [h[2], h[5], h[8]]; const k = 2 / (Math.hypot(...a) + Math.hypot(...b)) * (t[2] < 0 ? -1 : 1); a = a.map(x => x * k); b = b.map(x => x * k); t = t.map(x => x * k);
    const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = v => { const m = Math.hypot(...v); return v.map(x => x / m); }; const e1 = nm(a), e3 = nm(cr(a, b)), e2 = cr(e3, e1);
    const mk = (e1, e2, e3) => { const R = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(e1[i] * c.X[j] + e2[i] * c.Y[j] + e3[i] * c.n[j]); const o = apply(R, [0, 0, 0], c.o); return [...irot(R), t[0] - o[0], t[1] - o[1], t[2] - o[2], 0]; };
    starts.push(mk(e1, e2, e3)); // and the mirrored tilt, which looks almost the same on a small card
    const ray = nm(t), d = 2 * (e3[0] * ray[0] + e3[1] * ray[1] + e3[2] * ray[2]), z = nm([ray[0] * d - e3[0], ray[1] * d - e3[1], ray[2] * d - e3[2]].map(x => x)), z2 = (z[0] * ray[0] + z[1] * ray[1] + z[2] * ray[2]) * (e3[0] * ray[0] + e3[1] * ray[1] + e3[2] * ray[2]) < 0 ? z.map(x => -x) : z, k1 = e1[0] * z2[0] + e1[1] * z2[1] + e1[2] * z2[2], x2 = nm([0, 1, 2].map(i => e1[i] - z2[i] * k1)); starts.push(mk(x2, cr(z2, x2), z2)); }
  const all = starts.map(run).sort((a, b) => a.c - b.c), B = all[0]; if (!B) return null; const n = obs.length * 2, rms = Math.sqrt(B.r.slice(0, n).reduce((s, x) => s + x * x, 0) / (n / 2)); const alt = all.find(a => a.c > B.c * 1.0001 + 1e-9 && Math.hypot(a.q[0] - B.q[0], a.q[1] - B.q[1], a.q[2] - B.q[2]) > .05);
  const f = f0 * Math.exp(B.q[6]), R = rot(B.q), t = B.q.slice(3, 6), pose = { R, t, f, W, H, rms, q: B.q, ids: [...new Set(obs.map(o => o[2]))], unsure: !!alt && alt.c < B.c * 2.5 + .5 };
  // expected error at any point, in mm: pixel noise through the fit, plus `place` mm for laying the card on by hand
  const sig = Math.max(.25, rms * .75), dof = B.J.map(a => a.map(x => x)), A = dof.map(a => dof.map(b => a.reduce((s, x, i) => s + x * b[i], 0))), cov = []; for (let k = 0; k < 7; k++) { const e = Array(7).fill(0); e[k] = 1; cov.push(gauss(A.map((r, i) => r.map((x, j) => i === j ? x * (1 + 1e-12) + 1e-18 : x)), e) || e.map(() => 1e9)); }
  const P2 = q => p => { const c = apply(rot(q), q.slice(3, 6), p), g = f0 * Math.exp(q[6]); return [g * c[0] / c[2] + cx, g * c[1] / c[2] + cy, c[2] / g]; };
  const proj = P2(B.q); pose.px = p => { const a = proj(p); return [a[0], a[1]]; }; pose.mm = p => proj(p)[2]; // mm covered by one pixel at that point
  const far = seen.length > 1;
  pose.err = (p, place = 1) => { const h = [1e-5, 1e-5, 1e-5, 1e-2, 1e-2, 1e-2, 1e-5], a = proj(p); const D = h.map((d, k) => { const q = B.q.slice(); q[k] += d; const b = P2(q)(p); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }); let v = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) v += cov[i][j] * (D[i][0] * D[j][0] + D[i][1] * D[j][1]); const lever = (() => { const cs = cards.filter(c => pose.ids.includes(c.id)).map(c => c.o), m = [0, 1, 2].map(k => cs.reduce((s, c) => s + c[k], 0) / cs.length), sp = Math.max(...cs.map(c => Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2])), 45), d = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]); return Math.max(1, d / sp); })(); return 2 * Math.hypot(sig * Math.sqrt(Math.max(0, v)) * a[2], place * .5 * (pose.ids.length > 1 ? Math.max(1, lever * .75) : lever)); };
  // where a tapped pixel lands on a flat plane of the model (point q, normal n)
  pose.hit = (x, y, q, n) => { const d = [(x - cx) / f, (y - cy) / f, 1], Rt = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]], o = apply(Rt, [0, 0, 0], t.map(v => -v)), r = apply(Rt, [0, 0, 0], d), k = n[0] * r[0] + n[1] * r[1] + n[2] * r[2]; if (Math.abs(k) < 1e-6) return null; const s = (n[0] * (q[0] - o[0]) + n[1] * (q[1] - o[1]) + n[2] * (q[2] - o[2])) / k; return s > 0 ? [o[0] + r[0] * s, o[1] + r[1] * s, o[2] + r[2] * s] : null; };
  pose.eye = (() => { const Rt = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]; return apply(Rt, [0, 0, 0], t.map(v => -v)); })(); return pose;
}
root.KAr = { setup, find, photo, solve, gray };
})(typeof self !== 'undefined' ? self : globalThis);

KAr.codes=[1279,46386,3994,13101,39238,21662,31181,40494,50418,53078,63889,4519,10767,9393,9790,18021];KAr.setup(KAr.codes);

/* Five-point fix: tapped corners give the camera position, then the model is pulled onto the steel's own edges. */
(function (root) {
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const rot = r => { r = r.slice(0, 3); const t = Math.hypot(...r); if (t < 1e-9) return [1, -r[2], r[1], r[2], 1, -r[0], -r[1], r[0], 1]; const [x, y, z] = r.map(v => v / t), c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const irot = R => { const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), t = Math.acos(c); let v = [R[7] - R[5], R[2] - R[6], R[3] - R[1]]; const m = Math.hypot(...v); if (m > 1e-6) return v.map(x => x / m * t); if (t < 1e-6) return [0, 0, 0]; v = [Math.sqrt(Math.max(0, (R[0] + 1) / 2)), Math.sqrt(Math.max(0, (R[4] + 1) / 2)), Math.sqrt(Math.max(0, (R[8] + 1) / 2))]; if (R[1] < 0) v[1] = -v[1]; if (R[2] < 0) v[2] = -v[2]; return v.map(x => x * t); };
const apply = (R, t, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + t[2]];
function gauss(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;[M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-14) return null; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; } } return M.map((r, i) => r[n] / r[i]); }
const STEP = [1e-6, 1e-6, 1e-6, 1e-3, 1e-3, 1e-3, 1e-6], jac = (f, q) => STEP.map((d, k) => { const p = q.slice(); p[k] += d; const s = f(p); p[k] -= 2 * d; const m = f(p); return s.map((x, i) => (x - m[i]) / (2 * d)); });
function lm(f, q, n = 80) { let r = f(q), c = r.reduce((s, x) => s + x * x, 0), l = 1e-3, J; for (let it = 0; it < n; it++) { J = jac(f, q); const A = J.map(a => J.map(b => a.reduce((s, x, i) => s + x * b[i], 0))), g = J.map(a => -a.reduce((s, x, i) => s + x * r[i], 0)); let ok = false; for (let k = 0; k < 8; k++) { const d = gauss(A.map((a, i) => a.map((x, j) => i === j ? x * (1 + l) + 1e-12 : x)), g); if (d) { const p = q.map((x, i) => x + d[i]), e = f(p), z = e.reduce((s, x) => s + x * x, 0); if (z < c) { ok = c - z > 1e-9 * c; q = p; r = e; c = z; l = Math.max(l / 5, 1e-9); break; } } l *= 6; } if (!ok) break; } return { q, r, c, J: jac(f, q) }; }
function pack(q, J, W, H, f0, extra) { const cx = W / 2, cy = H / 2, f = f0 * Math.exp(q[6]), R = rot(q), t = q.slice(3, 6), P = v => p => { const c = apply(rot(v), v.slice(3, 6), p), g = f0 * Math.exp(v[6]); return [g * c[0] / c[2] + cx, g * c[1] / c[2] + cy, c[2] / g]; }, proj = P(q), A = J.map(a => J.map(b => a.reduce((s, x, i) => s + x * b[i], 0))), cov = STEP.map((_, k) => gauss(A.map((r, i) => r.map((x, j) => i === j ? x * (1 + 1e-9) + 1e-15 : x)), STEP.map((_, i) => i === k ? 1 : 0)) || STEP.map(() => 1e9)), Rt = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  return { R, t, f, W, H, q, ids: [], px: p => proj(p).slice(0, 2), mm: p => proj(p)[2], eye: apply(Rt, [0, 0, 0], t.map(v => -v)), hit: (x, y, o, n) => { const e = apply(Rt, [0, 0, 0], t.map(v => -v)), r = apply(Rt, [0, 0, 0], [(x - cx) / f, (y - cy) / f, 1]), k = dot(n, r); if (Math.abs(k) < 1e-6) return null; const s = dot(n, sub(o, e)) / k; return s > 0 ? [e[0] + r[0] * s, e[1] + r[1] * s, e[2] + r[2] * s] : null; },
    err: p => { const h = [1e-5, 1e-5, 1e-5, 1e-2, 1e-2, 1e-2, 1e-5], a = proj(p), D = h.map((d, k) => { const v = q.slice(); v[k] += d; const b = P(v)(p); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }); let v = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) v += cov[i][j] * (D[i][0] * D[j][0] + D[i][1] * D[j][1]); return 2 * Math.hypot(Math.sqrt(Math.max(0, v)) * a[2] * extra.scale, extra.floor); }, ...extra }; }
// pts: [{p:[mm], xy:[px]}]; tap: how well a finger can place a point, in photo pixels; q0: starting view from the 3D screen
function points(pts, W, H, f0, free, q0, tap) { const cx = W / 2, cy = H / 2, F = q => { const R = rot(q), t = q.slice(3, 6), f = f0 * Math.exp(q[6]), o = []; for (const { p, xy } of pts) { const c = apply(R, t, p); if (c[2] < 1) { o.push(1e4, 1e4); continue; } o.push((f * c[0] / c[2] + cx - xy[0]) / tap, (f * c[1] / c[2] + cy - xy[1]) / tap); } o.push(q[6] * free); return o; };
  const R0 = rot(q0), mul = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j])), m = [0, 1, 2].map(k => pts.reduce((s, a) => s + a.p[k], 0) / pts.length), tries = []; let sp = 0, sq = 0; for (const a of pts) for (const b of pts) { const u = apply(R0, [0, 0, 0], sub(a.p, b.p)); sp = Math.max(sp, Math.hypot(u[0], u[1])); sq = Math.max(sq, Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1])); } const Z = f0 * sp / Math.max(sq, 1), mx = pts.reduce((s, a) => s + a.xy[0], 0) / pts.length, my = pts.reduce((s, a) => s + a.xy[1], 0) / pts.length;
  for (const [a, b] of [[0, 0], [.35, 0], [-.35, 0], [0, .35], [0, -.35], [.3, .3], [-.3, -.3], [.3, -.3], [-.3, .3]]) for (const k of [1, 1.25]) { const R = mul(rot([a, b, 0]), R0), c = apply(R, [0, 0, 0], m); tries.push(lm(F, [...irot(R), (mx - cx) / f0 * Z * k - c[0], (my - cy) / f0 * Z * k - c[1], Z * k - c[2], 0], 60)); }
  tries.sort((a, b) => a.c - b.c); const B = tries[0], n = pts.length, off = pts.map((_, i) => Math.hypot(B.r[2 * i], B.r[2 * i + 1]) * tap), alt = tries.find(x => x.c > B.c + 1e-6 && Math.hypot(x.q[0] - B.q[0], x.q[1] - B.q[1], x.q[2] - B.q[2]) > .08); const rms = Math.sqrt(off.reduce((s, x) => s + x * x, 0) / n);
  return pack(B.q, B.J, W, H, f0, { scale: Math.max(1, rms / tap), floor: 1.5, rms, off, by: 'points', unsure: !!alt && alt.c < B.c * 2 + 4 }); }
// segs: model edges [[a,b],...] in mm to line up on; tris: flat list of triangle corners for hiding edges at the back
function snap(g, W, H, pose, segs, tris, pts, f0, free, tap, opt) {
  const cx = W / 2, cy = H / 2, at = (x, y) => { if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return NaN; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, i = b * W + a; return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + W] * (1 - u) + g[i + W + 1] * u) * v; };
  const T = tris && tris.T || []; if (Array.isArray(tris)) for (let i = 0; i < tris.length; i += 3) { const a = tris[i], e1 = sub(tris[i + 1], a), e2 = sub(tris[i + 2], a); T.push([a, e1, e2]); }
  const hidden = typeof tris === 'function' ? tris : (p, eye) => { const d = sub(eye, p), L = Math.hypot(...d), u = d.map(x => x / L), o = p.map((x, k) => x + u[k] * 2.5); for (const [a, e1, e2] of T) { const h = cross(u, e2), k = dot(e1, h); if (Math.abs(k) < 1e-9) continue; const s = sub(o, a), v = dot(s, h) / k; if (v < 0 || v > 1) continue; const c = cross(s, e1), w = dot(u, c) / k; if (w < 0 || v + w > 1) continue; const t = dot(e2, c) / k; if (t > 1) return true; } return false; };
  let q = pose.q.slice(), last = null, eye = pose.eye; const S = []; for (const [a, b] of segs) { const pa = pose.px(a), pb = pose.px(b), L = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]); if (L < 14) continue; const n = Math.min(40, Math.max(3, Math.round(L / 28))); for (let i = 0; i < n; i++) { const t = (i + .5) / n, p = a.map((x, k) => x + (b[k] - x) * t); if (!hidden(p, eye)) S.push([p, a, b]); } } if (S.length < 24) { root.KAr.why = 'few edge samples ' + S.length; return null; } const cap = opt && opt.max || 2500; if (S.length > cap) { const k = S.length / cap, z = S.slice(); S.length = 0; for (let i = 0; i < cap; i++) S.push(z[Math.floor(i * k)]); } const reach = opt && opt.reach || Math.max(6, Math.min(W / 90, 2.2 * Math.max(tap, pose.rms)));
  for (const rad of opt && opt.quick ? [reach, reach * .5, 3] : [reach, reach * .6, reach * .35, Math.max(3, W / 1000)]) {
    const R = rot(q), t = q.slice(3, 6), f = f0 * Math.exp(q[6]), px = p => { const c = apply(R, t, p); return [f * c[0] / c[2] + cx, f * c[1] / c[2] + cy]; }, M = [];
    for (const [p, a, b] of S) { const c = px(p), pa = px(a), pb = px(b), L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1, nx = -(pb[1] - pa[1]) / L, ny = (pb[0] - pa[0]) / L, tx = -ny, ty = nx, K = Math.ceil(rad) + 2, v = []; for (let k = -K; k <= K; k++) { let s = 0; for (const o of [-2, 0, 2]) s += at(c[0] + nx * k + tx * o, c[1] + ny * k + ty * o); v.push(s / 3); } let best = 0, bk = 0; for (let k = 2; k < v.length - 2; k++) { const e = Math.abs(v[k + 1] + v[k + 2] - v[k - 1] - v[k - 2]) / 2, d = k - K, w = e * (1 - .45 * Math.abs(d) / rad); if (Math.abs(d) <= rad && w > best) { best = w; bk = k; } } if (!(best > 7)) continue; const e = k => Math.abs(v[k + 1] + v[k + 2] - v[k - 1] - v[k - 2]), y0 = e(Math.max(2, bk - 1)), y1 = e(bk), y2 = e(Math.min(v.length - 3, bk + 1)), z = y0 - 2 * y1 + y2, o = bk - K + (Math.abs(z) > 1e-6 ? Math.max(-.5, Math.min(.5, .5 * (y0 - y2) / z)) : 0); M.push({ p, n: [nx, ny], d: nx * (c[0] + nx * o) + ny * (c[1] + ny * o) }); }
    if (M.length < 20) { root.KAr.why = 'few edges found ' + M.length + ' of ' + S.length + ' rad ' + rad.toFixed(1); return null; } const F = sc => v => { const R = rot(v), t = v.slice(3, 6), f = f0 * Math.exp(v[6]), o = []; for (const m of M) { const c = apply(R, t, m.p), e = (m.n[0] * (f * c[0] / c[2] + cx) + m.n[1] * (f * c[1] / c[2] + cy) - m.d) / sc; o.push(Math.sign(e) * Math.sqrt(Math.log(1 + e * e))); } const k = Math.sqrt(M.length / 40); for (const { p, xy } of pts) { const c = apply(R, t, p); o.push((f * c[0] / c[2] + cx - xy[0]) / (tap * 1.6) * k * .5, (f * c[1] / c[2] + cy - xy[1]) / (tap * 1.6) * k * .5); } o.push(v[6] * free); return o; };
    const sc = Math.max(.8, rad / 4), r = lm(F(sc), q, opt && opt.quick ? 10 : 25); q = r.q; last = { r, sc, M, F }; }
  const R = rot(q), t = q.slice(3, 6), f = f0 * Math.exp(q[6]), res = last.M.map(m => { const c = apply(R, t, m.p); return Math.abs(m.n[0] * (f * c[0] / c[2] + cx) + m.n[1] * (f * c[1] / c[2] + cy) - m.d); }), good = res.filter(x => x < 2.5).length, share = good / S.length; const moved = Math.max(...pts.map(({ p, xy }) => { const c = apply(R, t, p); return Math.hypot(f * c[0] / c[2] + cx - xy[0], f * c[1] / c[2] + cy - xy[1]); }));
  if (share < (opt && opt.share || .45) || moved > Math.max(4.5 * tap, 3 * pose.rms + 3 * tap)) { root.KAr.why = 'share ' + share.toFixed(2) + ' moved ' + moved.toFixed(1); return null; } const s = res.filter(x => x < 2.5), rms = Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length); return pack(q, last.r.J, W, H, f0, { scale: 1.6 * Math.max(1, last.sc) , floor: 1.5, rms, off: pose.off, by: 'edges', share, unsure: pose.unsure }); }
/* Following the steel with no card in view. Once a card (or matched corners) has fixed where the piece is, marks on its
   surface are followed from one camera frame to the next and the model is pulled back onto the steel's own edges each time. */
function mk(q, W, H, f0, extra) { return pack(q, STEP.map((_, i) => STEP.map((_, j) => i === j ? 1 : 0)), W, H, f0, { scale: 1, floor: 1.5, rms: 1, off: [], ...extra }); }
function pyramid(g, W, H) { const L = [{ g, W, H }]; for (let k = 0; k < 3; k++) { const a = L[k], w = a.W >> 1, h = a.H >> 1, o = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const r = 2 * y * a.W; for (let x = 0; x < w; x++) { const i = r + 2 * x; o[y * w + x] = (a.g[i] + a.g[i + 1] + a.g[i + a.W] + a.g[i + a.W + 1] + 2) >> 2; } } L.push({ g: o, W: w, H: h }); } return L; }
const bil = (a, x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, i = Y * a.W + X, g = a.g; return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + a.W] * (1 - u) + g[i + a.W + 1] * u) * v; };
const RW = 7, NW = 2 * RW + 1, tI = new Float32Array(NW * NW), tX = new Float32Array(NW * NW), tY = new Float32Array(NW * NW);
function lk1(A, B, x, y, gx, gy) {
  let dx = (gx || 0) / 8, dy = (gy || 0) / 8, res = 0;
  for (let l = 3; l >= 0; l--) {
    const a = A[l], b = B[l], s = 1 / (1 << l), px = x * s, py = y * s, m = RW + 2;
    if (px < m || py < m || px > a.W - m - 1 || py > a.H - m - 1) { if (l === 0) return null; dx *= 2; dy *= 2; continue; }
    let gxx = 0, gxy = 0, gyy = 0, k = 0;
    for (let j = -RW; j <= RW; j++) for (let i = -RW; i <= RW; i++, k++) { const X = px + i, Y = py + j, ix = (bil(a, X + 1, Y) - bil(a, X - 1, Y)) / 2, iy = (bil(a, X, Y + 1) - bil(a, X, Y - 1)) / 2; tI[k] = bil(a, X, Y); tX[k] = ix; tY[k] = iy; gxx += ix * ix; gxy += ix * iy; gyy += iy * iy; }
    const det = gxx * gyy - gxy * gxy, lam = (gxx + gyy - Math.sqrt((gxx - gyy) * (gxx - gyy) + 4 * gxy * gxy)) / 2;
    if (lam < NW * NW * 1.5 || det < 1e-6) { if (l === 0) return null; dx *= 2; dy *= 2; continue; }
    for (let it = 0; it < 10; it++) {
      const qx = px + dx, qy = py + dy; if (qx < m || qy < m || qx > b.W - m - 1 || qy > b.H - m - 1) return null;
      let bx = 0, by = 0; k = 0; for (let j = -RW; j <= RW; j++) for (let i = -RW; i <= RW; i++, k++) { const d = tI[k] - bil(b, qx + i, qy + j); bx += d * tX[k]; by += d * tY[k]; }
      const ux = (gyy * bx - gxy * by) / det, uy = (gxx * by - gxy * bx) / det; dx += ux; dy += uy; if (ux * ux + uy * uy < 9e-4) break;
    }
    if (l === 0) { const qx = px + dx, qy = py + dy; if (qx < m || qy < m || qx > b.W - m - 1 || qy > b.H - m - 1) return null; k = 0; for (let j = -RW; j <= RW; j++) for (let i = -RW; i <= RW; i++, k++) res += Math.abs(tI[k] - bil(b, qx + i, qy + j)); if (res / (NW * NW) > 14) return null; }
    if (l > 0) { dx *= 2; dy *= 2; }
  }
  return [x + dx, y + dy];
}
function corners(a, cell) { const W = a.W, H = a.H, g = a.g, xx = new Float32Array(W * H), xy = new Float32Array(W * H), yy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) { const ix = g[i + 1] - g[i - 1], iy = g[i + W] - g[i - W]; xx[i] = ix * ix; xy[i] = ix * iy; yy[i] = iy * iy; }
  const box = s => { const t = new Float32Array(W * H), o = new Float32Array(W * H); for (let y = 0; y < H; y++) { let r = 0; const b = y * W; for (let x = 0; x < W; x++) { r += s[b + x]; if (x >= 5) r -= s[b + x - 5]; t[b + x] = r; } } for (let x = 0; x < W; x++) { let r = 0; for (let y = 0; y < H; y++) { r += t[y * W + x]; if (y >= 5) r -= t[(y - 5) * W + x]; o[y * W + x] = r; } } return o; };
  const A = box(xx), B = box(xy), C = box(yy), out = [];
  for (let cy = 10; cy + cell < H - 10; cy += cell) for (let cx = 10; cx + cell < W - 10; cx += cell) { let best = 0, bx = 0, by = 0; for (let y = cy; y < cy + cell; y++) for (let x = cx, i = y * W + cx; x < cx + cell; x++, i++) { const a = A[i], c = C[i], b = B[i], l = (a + c - Math.sqrt((a - c) * (a - c) + 4 * b * b)) / 2; if (l > best) { best = l; bx = x; by = y; } } if (best > 600) out.push([bx - 2, by - 2, best]); }
  return out.sort((p, q) => q[2] - p[2]); }
function tracker(segs, tris) {
  const T = []; for (let i = 0; i < tris.length; i += 3) { const a = tris[i]; T.push([a, sub(tris[i + 1], a), sub(tris[i + 2], a)]); }
  let st = null;
  const cast = (R, eye, f, cx, cy, x, y) => { const a = (x - cx) / f, b = (y - cy) / f, u = [R[0] * a + R[3] * b + R[6], R[1] * a + R[4] * b + R[7], R[2] * a + R[5] * b + R[8]]; let best = Infinity; for (const [o, e1, e2] of T) { const h = cross(u, e2), k = dot(e1, h); if (Math.abs(k) < 1e-9) continue; const s = sub(eye, o), v = dot(s, h) / k; if (v < 0 || v > 1) continue; const c = cross(s, e1), w = dot(u, c) / k; if (w < 0 || v + w > 1) continue; const t = dot(e2, c) / k; if (t > 1 && t < best) best = t; } return best < Infinity ? { t: best, p: [eye[0] + u[0] * best, eye[1] + u[1] * best, eye[2] + u[2] * best] } : null; };
  const seed = (pose, P) => { const R = rot(pose.q), cx = st.W / 2, cy = st.H / 2, f = st.f, eye = pose.eye; for (const [x, y] of corners(P[1], 14)) { if (st.pts.length >= 70) break; const X = 2 * x + 1, Y = 2 * y + 1; if (st.pts.some(a => Math.abs(a.xy[0] - X) < 22 && Math.abs(a.xy[1] - Y) < 22)) continue; const h = cast(R, eye, f, cx, cy, X, Y); if (!h) continue; let ok = true; for (const [i, j] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) { const n = cast(R, eye, f, cx, cy, X + i, Y + j); if (!n || Math.abs(n.t - h.t) > .04 * h.t) { ok = false; break; } } if (ok) st.pts.push({ p: h.p, xy: [X, Y] }); } };
  return {
    get on() { return !!st; },
    drop() { st = null; },
    anchor(g, W, H, pose) { st = { P: pyramid(g, W, H), W, H, f: pose.f, q: [...pose.q.slice(0, 6), 0], pts: [], age: 0, fail: 0, v: null }; seed(mk(st.q, W, H, st.f), st.P); },
    step(g, W, H, fix) {
      if (!st || W !== st.W || H !== st.H) return null; const P = pyramid(g, W, H), cx = W / 2, cy = H / 2, f = st.f; let use = [];
      const gq = st.v ? st.q.map((x, i) => i < 6 ? x + st.v[i] : x) : st.q, gR = rot(gq), gt = gq.slice(3, 6);
      for (const a of st.pts) { const c = apply(gR, gt, a.p), gx = c[2] > 1 ? f * c[0] / c[2] + cx - a.xy[0] : 0, gy = c[2] > 1 ? f * c[1] / c[2] + cy - a.xy[1] : 0, n = lk1(st.P, P, a.xy[0], a.xy[1], gx, gy); if (!n) continue; const b = lk1(P, st.P, n[0], n[1], a.xy[0] - n[0], a.xy[1] - n[1]); if (!b || Math.hypot(b[0] - a.xy[0], b[1] - a.xy[1]) > .8) continue; use.push({ p: a.p, xy: n }); }
      const marks = use.length; if (fix) for (let k = 0; k < 3; k++) use.push(...fix);
      let q = use.length >= 6 ? gq.slice() : st.q.slice(), rms = 2;
      if (use.length >= 6) for (let pass = 0; pass < 3; pass++) { if (fix && pass) break; const u = use, F = v => { const R = rot(v), t = v.slice(3, 6), o = []; for (const { p, xy } of u) { const c = apply(R, t, p); if (c[2] < 1) { o.push(1e3, 1e3); continue; } const ex = f * c[0] / c[2] + cx - xy[0], ey = f * c[1] / c[2] + cy - xy[1], e = Math.hypot(ex, ey), w = e > 3 ? Math.sqrt(3 / e) : 1; o.push(ex * w, ey * w); } o.push(v[6] * 1e4); return o; }, r = lm(F, q, 12); q = r.q; const R = rot(q), t = q.slice(3, 6), off = u.map(({ p, xy }) => { const c = apply(R, t, p); return Math.hypot(f * c[0] / c[2] + cx - xy[0], f * c[1] / c[2] + cy - xy[1]); }), med = off.slice().sort((a, b) => a - b)[off.length >> 1], lim = Math.max(2, 3 * med), kept = u.filter((_, i) => off[i] < lim), ok = off.filter(x => x < lim); rms = Math.sqrt(ok.reduce((s, x) => s + x * x, 0) / Math.max(1, ok.length)); if (kept.length === u.length || kept.length < 6) break; use = kept; }
      else if (st.v) q = q.map((x, i) => i < 6 ? x + st.v[i] : x);
      const good = use.length >= 6, p0 = mk(q, W, H, f, { rms: Math.max(1, rms) });
      let s = snap(g, W, H, p0, segs, { T }, good ? use : [], f, 1e4, 1.5, { max: 500, quick: 1, share: .3, reach: good ? Math.max(5, W / 220) : Math.max(10, W / 70) });
      if (!s && good) s = snap(g, W, H, p0, segs, { T }, use, f, 1e4, 1.5, { max: 500, quick: 1, share: .3, reach: Math.max(10, W / 70) });
      if (!s && good && use.length >= 12 && rms < 1.2) { s = p0; s.loose = 1; }
      if (!s) { if (++st.fail > 8) st = null; return null; }
      st.fail = s.loose ? st.fail + 1 : 0; if (st.fail > 6) { st = null; return null; }
      const R = rot(s.q), t = s.q.slice(3, 6); st.v = s.q.slice(0, 6).map((x, i) => x - st.q[i]); st.q = [...s.q.slice(0, 6), 0];
      st.pts = use.slice(0, marks).filter(({ p, xy }) => { const c = apply(R, t, p); return Math.hypot(f * c[0] / c[2] + cx - xy[0], f * c[1] / c[2] + cy - xy[1]) < 3; });
      st.P = P; if (st.pts.length < 45) seed(mk(st.q, W, H, f), P);
      s.by = 'track'; s.age = ++st.age; s.marks = st.pts.length; s.unsure = false; return s; }
  };
}
Object.assign(root.KAr, { points, snap, irot, rot, apply, tracker });
})(typeof self !== 'undefined' ? self : globalThis);
