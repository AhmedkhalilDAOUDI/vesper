// Midnight, an original 32-bar instrumental in C minor. No samples.
// From the project root (C++17 and FFmpeg):
// c++ -O3 -std=c++17 tools/score.cpp -o /tmp/score && /tmp/score | ffmpeg -f f32le -ar 48000 -ac 2 -i - -c:a aac -b:a 160k -movflags +faststart -y audio/midnight.m4a
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <vector>
using namespace std;

constexpr int sr = 48000, beat = 46080, N = 128 * beat;
constexpr double tau = 6.283185307179586;
struct Frame { float l, r; };
static Frame dry[N], send[N];
static unsigned seed = 357;
double noise() {
    seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5;
    return seed / 2147483648.0 - 1;
}
double ease(double x) { return 1 - exp(-max(x, 0.0)); }
enum Voice { Bass, Keys, Glass, Strings, Horn, Brush };
void note(Voice v, double at, int midi, double duration, double amp, double pan) {
    const int origin = (N + int(at * beat)) % N;
    const double hz = 440 * exp2((midi - 69 + 0.016 * noise()) / 12);
    const double dt = 1. / sr, end = duration * beat * dt;
    const double phase = tau * noise();
    const double rel[] = {.13, .32, .65, .84, .25, .08};
    const double room[] = {.105, .41, .61, .67, .62, .46};
    const double left = amp * sqrt(.5 - .49*pan), right = amp * sqrt(.5 + .49*pan);
    double x = 0, soft = 0, air = 0, breath = 0;
    for (int k=0; k<int((end + 7*rel[v])*sr); ++k) {
        double t = k * dt, n = noise(), a = 0;
        soft += .24 * (n - soft);
        air += .052 * (soft - air);
        double wobble = sin(phase + t * 29.4);
        double drift = .00095 * sin(phase + 3.16*t);
        if (v == Horn)
            drift += -.026*exp(-t*22) + .0048*wobble*ease(4*t-1) - .018*ease((t-end+.05)*6);
        if (v == Bass) drift += .014 * exp(-t*28);
        x += tau * hz * dt * (1+drift);
        switch(v) {
            case Bass:
                a = .83*sin(x) + .53*sin(2*x+.12)*exp(-.34*t)
                  + .32*sin(3*x)*exp(-1.9*t) + .15*sin(4.013*x)*exp(-3*t)
                  + .088*sin(6.05*x)*exp(-7*t) + 1.3*air*exp(-52*t);
                a *= ease(170*t)*exp(-.65*t);
                break;
            case Keys: {
                // Soft tine with a percussive, slightly inharmonic attack and beating pickup.
                double mod = (.21 + amp*.86)*exp(-3*t)*sin(2.003*x+.2);
                a = .78*sin(x+mod) + .235*sin(1.0021*x + mod + .37)
                  + .2*exp(-1.5*t)*sin(2.001*x+.43)
                  + .18*exp(-2.5*t)*sin(3.009*x+.72)
                  + .108*exp(-7*t)*sin(5.015*x) + .18*air*exp(-24*t);
                a *= ease(t*180)*exp(-(.62+.0004*hz)*t);
                break;
            }
            case Glass:
                a = sin(x+.09*sin(3*x)*exp(-2*t)) + .16*exp(-3*t)*sin(3.987*x)
                  + .08*exp(-5*t)*sin(9.21*x);
                a *= ease(95*t)*exp(-.84*t)*(.84+.16*sin(phase+24*t));
                break;
            case Strings:
                a = .42*sin(.9967*x) + .34*sin(1.0039*x) + .25*sin(x+.64)
                  + .23*sin(2.004*x) + .18*sin(1.997*x+1.4)
                  + .1*sin(3.007*x) + .066*sin(4.013*x) + .014*air;
                a *= ease(1.8*t)*(.83+.17*sin(phase+1.06*t))*ease((end+.28-t)*.95);
                break;
            case Horn: {
                // A filtered, breath-driven cup mute. The upper partials open as the note swells.
                breath += .002*(n-breath);
                double b = ease(13*t) * (.84+.145*sin(t*3.5-.73)+.045*wobble + .39*breath);
                double y = x + .017*air;
                a = .72*sin(y) + b*(.53*sin(2*y+.37)+.44*sin(3*y+.86))
                  + b*b*(.22*sin(4*y+1.17) + .16*sin(5*y+1.29) + .083*sin(6*y+1.48));
                a = b*a + .13*(soft-air)*(.31*b+exp(-t*13));
                a *= ease(t*36)*(.35+.65*ease((end+.05-t)*5));
                break;
            }
            case Brush:
                a = .57*(n-soft*1.75+.75*air)*ease(54*t)*exp(-6.2*t)
                  + .27*(soft-air)*ease(12*t)*exp(-2.1*t);
                break;
        }
        a *= exp(-max(t-end, 0.)/rel[v]);
        int i = (origin+k) % N;
        dry[i].l += left*a; dry[i].r += right*a;
        send[i].l += room[v]*left*a; send[i].r += room[v]*right*a;
    }
}

struct Bar { int root, chord[4], approach; };
const Bar chart[] = {
    {36,{51,55,58,62},40}, {29,{51,57,62,67},36}, {29,{51,56,60,67},33}, {34,{50,56,60,67},38},
    {39,{50,55,58,65},39}, {32,{48,55,58,63},33}, {38,{48,53,56,63},32}, {31,{47,53,56,62},35},
    {36,{51,55,58,62},35}, {34,{50,53,57,60},31}, {32,{48,55,58,63},39}, {32,{47,53,58,63},32},
    {31,{48,51,58,62},30}, {29,{51,56,60,67},37}, {38,{48,53,56,63},32}, {31,{47,53,56,63},37},
    {39,{50,55,58,65},38}, {31,{50,53,58,65},32}, {37,{47,53,55,63},37}, {36,{52,55,58,61},30},
    {29,{51,56,60,67},31}, {32,{47,53,58,63},34}, {39,{50,55,58,65},38}, {31,{47,53,56,62},35},
    {36,{51,55,58,62},35}, {34,{50,53,57,60},31}, {32,{48,55,58,63},33}, {37,{47,53,55,63},36},
    {36,{51,55,58,62},30}, {29,{51,56,60,67},37}, {38,{48,53,56,63},32}, {31,{47,53,56,62},35}
};
struct Line { double at; int key; double len, strength; };
void compose() {
    for(int b=0; b<32; ++b) {
        const Bar &bar=chart[b];
        const double t=4*b, level=1 + .07*noise();
        note(Bass,t+.017,bar.root,2.58+.39*noise(),.29*level,0);
        if (b%4 != 0 && b != 31) note(Bass,t+(b%2?3.04:3.57),bar.approach,.36,.147,.01);
        for(int i=0; i<4; ++i) {
            int key=bar.chord[i];
            double offset=(b%4==2?.58:0) + .027*i + .01*noise();
            if (b%4==0 && i==3) offset+=.53;
            note(Keys,t+offset,key,2.47+.5*noise(),(.113+.017*noise())*level,-.36+i*.17);
            if (i!=2 || (b>=16 && b<24))
                note(Strings,t-.32+.22*noise(),key-(i==3?12:0),4.84,.061*level,(i%2?1:-1)*(.49+.22*noise()));
            if ((b%4==1 || b%4==2 || (b>=16 && b<24)) && i>1)
                note(Keys,t+2.61+.028*i,key,.84,.061+.012*noise(),-.19);
        }
        if(b>3 && b<30) {
            note(Brush,t+1.04,0,1,.023,.4);
            note(Brush,t+3.03,0,1,.019,-.33);
            if(b>=16&&b<24) note(Brush,t+3.63,0,.68,.01,.36);
        }
    }
    const Line piano[] = {
        {.12,67,1.34,1},{1.64,70,.42,.79},{2.06,74,1.78,1},{4.66,72,.82,.84},{5.62,69,1.63,.88},
        {9.09,68,.92,.85},{10.13,67,1.4,.84},{11.65,63,.32,.66},{12.09,65,1.9,.83},
        {15.61,62,.33,.59},{16.09,67,1.45,.81},{17.66,70,.37,.58},{18.08,77,1.7,.84},
        {20.6,75,1.25,.84},{22.12,72,1.6,.81},{25.1,68,.8,.72},{26.13,65,1.44,.72},{28.06,62,2.39,.67},
        {39.62,69,.36,.6},{40.14,70,1.94,.72},{47.59,65,.4,.68},{48.11,67,1,.75},{49.59,62,1.27,.65},
        {55.13,75,.73,.65},{56.08,72,1.45,.81},{57.62,68,.38,.66},{58.12,65,1.22,.72},
        {65.6,70,.45,.73},{66.17,77,1.63,.83},{68.15,74,1.62,.79},{70.07,70,1.28,.83},
        {78.12,67,.68,.72},{79.04,64,.51,.65},{79.66,61,.26,.5},{80.06,60,2.7,.71},
        {84.17,68,.92,.69},{85.12,71,1.18,.78},{86.65,77,1.3,.76},{88.08,79,1.41,.79},{89.65,77,.31,.64},
        {90.15,74,1.48,.79},{92.1,68,.79,.66},{93.09,67,1.21,.8},{94.65,62,.66,.59},
        {103.64,69,.31,.59},{104.12,70,1.57,.75},{106.16,75,1.42,.71},{110.63,71,.89,.54},
        {115.57,67,.33,.69},{116.13,68,1.6,.8},{117.94,72,1.19,.71},{120.08,68,1.34,.75},
        {121.66,65,.38,.56},{122.1,63,1.3,.61},{124.19,62,2.1,.61},{126.69,59,.78,.49}
    };
    for(auto n:piano) {
        note(Keys,n.at,n.key,n.len,.177*n.strength,.14);
        if(n.len>1.35) note(Glass,n.at+.026,n.key+12,n.len,.032*n.strength,-.38);
    }
    const Line horn[] = {
        {31.57,62,.47,.74},{32.1,67,1.5,.93},{33.63,70,.41,.7},{34.07,74,2.29,.88},
        {36.72,72,1.01,.85},{37.86,69,1.19,.71},{41.56,67,2.31,.72},{44.16,65,1.02,.75},
        {45.36,63,1.41,.66},{50.62,62,1.25,.77},{52.11,63,1.8,.75},{54.14,60,.7,.68},
        {59.61,60,.38,.52},{60.06,59,1.94,.68},{62.14,62,1.76,.57},{64.14,63,1.24,.66},
        {71.59,62,.38,.56},{72.09,65,1.33,.76},{73.61,67,.4,.63},{74.1,71,1.6,.83},
        {76.08,70,1.81,.86},{80.09,68,1.27,.72},{81.58,67,.43,.56},{82.1,63,1.62,.69},
        {95.6,62,.37,.63},{96.1,67,1.49,.86},{97.64,70,.41,.73},{98.09,74,2.44,.91},
        {100.75,72,1.2,.84},{102.04,69,.96,.68},{107.63,63,.43,.64},{108.13,65,1.66,.74},
        {110.18,67,1.17,.76},{112.1,63,2.68,.68}
    };
    for(auto n:horn) note(Horn,n.at,n.key,n.len,.157*n.strength,-.15);
}

// Run the room through one full preroll so its decay continues at the loop seam.
void mix() {
    const int length[8]={1693,2003,2237,2647,2999,3313,3767,4153};
    float loop[8][4200]={}, tail[8]={}, rumble[8]={}, output[8]={};
    double lowL=0,lowR=0, energy=0, peak=0;
    for(int k=0;k<2*N;k++) {
        int i=k%N;
        auto early=send[(i+N-1372)%N], echo=send[(i+N-beat*3/4)%N];
        double l=early.l+.33*echo.r, r=early.r+.33*echo.l;
        double sum=0;
        for(int j=0;j<8;j++) {
            double sample=loop[j][k%length[j]];
            tail[j]+=.32*(sample-tail[j]);
            rumble[j]+=.006*(tail[j]-rumble[j]);
            output[j]=tail[j]-.29*rumble[j];
            sum+=output[j];
        }
        for(int j=0;j<8;j++) {
            double input=(j%2 ? r:l)*(j<4?.51:-.51);
            loop[j][k%length[j]]=input+(.922-.007*j)*(.25*sum-output[j]);
        }
        l=dry[i].l+.16*echo.r+.39*(output[0]-output[4]+output[3]-output[7]);
        r=dry[i].r+.16*echo.l+.39*(output[2]-output[6]+output[5]-output[1]);
        lowL+=.0033*(l-lowL); lowR+=.0033*(r-lowR);
        if(k<N) continue;
        l=tanh((l-lowL)*1.23);
        r=tanh((r-lowR)*1.23);
        energy+=l*l+r*r;
        peak=max({peak,abs(l),abs(r)});
        dry[i]={float(l),float(r)};
    }
    double gain=min(.80/peak,.137/sqrt(energy/(2*N)));
    fprintf(stderr,"Peak %.4f RMS %.4f gain %.4f\n",peak,sqrt(energy/(2*N)),gain);
    // Put the file boundary in the quietest 1.5 ms near the downbeat.
    // Taper away any AAC startup transient without cutting the room tail.
    int split=N;
    double best=1e6;
    for(int i=N-sr/10;i<N-36;i++) {
        double power=0;
        for(int j=i-36;j<i+36;j++) power+=dry[j].l*dry[j].l+dry[j].r*dry[j].r;
        if(power<best) { best=power; split=i; }
    }
    rotate(dry,dry+split,dry+N);
    for(int i=0; i<N; i++) {
        double g=gain*(.5-.5*cos(tau*min({36,i,N-1-i})/72.));
        dry[i].l*=g; dry[i].r*=g;
    }
    fwrite(dry,sizeof(Frame),N,stdout);
}
int main() { compose(); mix(); }
