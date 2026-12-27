"""Stand-in for the OSL query library: reads a compiled shader's parameters straight from the .oso text."""
import types,enum
class V(enum.Enum): NONE=0;COLOR=1;POINT=2;VECTOR=3;NORMAL=4
class A(enum.Enum): SCALAR=1;VEC3=3
class B(enum.Enum): INT=1;FLOAT=2;STRING=3
class T:
    def __init__(s,t): s.vecsemantics={'color':V.COLOR,'point':V.POINT,'vector':V.VECTOR,'normal':V.NORMAL}.get(t,V.NONE); s.vecsemantics.__class__.COLOR; s.aggregate=A.VEC3 if s.vecsemantics!=V.NONE else A.SCALAR; s.basetype={'int':B.INT,'string':B.STRING}.get(t,B.FLOAT); s.arraylen=0
class P:
    def __init__(s,out,t,n,v): s.isoutput=out; s.name=n; s.type=T(t); s.metadata=[]; s.isclosure=s.isstruct=s.varlenarray=False; s.value=v
class OSLQuery:
    def __init__(s,f):
        s.parameters=[]
        for l in open(f):
            w=l.split('#')[0].split('%')[0].split()
            if w[:1] in(['param'],['oparam']):
                t,n=w[1],w[2]; k=3 if t in('color','point','vector','normal') else 1; v=[float(x) for x in w[3:3+k] if x[0] in '-.0123456789']; v+= [0.]*(k-len(v)) if len(v)!=1 else v*(k-1); s.parameters.append(P(w[0]=='oparam',t,n,tuple(v) if k==3 else v[0]))
